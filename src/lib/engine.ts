import type { RawScore } from './chess-utils';
import { withBase } from './router';

export type EngineBackend = 'native' | 'wasm';

export interface EngineInfoLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  score?: RawScore;
  pv: string[];
  nodes?: number;
  nps?: number;
  time?: number;
  hashfull?: number;
}

export interface SearchParams {
  fen: string;
  multipv?: number;
  depth?: number;
  movetime?: number;
  skill?: number;
  limitStrength?: boolean;
  elo?: number;
  searchmoves?: string[];
  newGame?: boolean;
  onInfo?: (line: EngineInfoLine, all: EngineInfoLine[]) => void;
}

export interface SearchResult {
  bestmove: string | null;
  ponder?: string;
  lines: EngineInfoLine[];
  cancelled: boolean;
}

export interface SearchHandle {
  promise: Promise<SearchResult>;
  cancel: () => void;
}

export interface EngineStatus {
  state: 'idle' | 'connecting' | 'ready' | 'error';
  backend: EngineBackend | null;
  name: string;
  threads: number;
  hash: number;
  error?: string;
}

interface Task {
  params: SearchParams;
  resolve: (r: SearchResult) => void;
  cancelled: boolean;
  lines: Map<number, EngineInfoLine>;
  started: boolean;
}

interface NativeInfo {
  native: boolean;
  engine?: string;
  threads?: number;
  hash?: number;
}

type StatusListener = (s: EngineStatus) => void;

const WASM_WORKER_URL = withBase('/engine/stockfish-19-lite-single.js');

export class Engine {
  private transport: { send: (cmd: string) => void; close: () => void } | null = null;
  private waiter: { fn: (line: string) => void } | null = null;
  private queue: Task[] = [];
  private current: Task | null = null;
  private running = false;
  private optionCache: Record<string, string | number | boolean> = {};
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private statusListeners = new Set<StatusListener>();
  private options = new Set<string>();

  status: EngineStatus = { state: 'idle', backend: null, name: 'Stockfish 19', threads: 1, hash: 16 };

  onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => this.statusListeners.delete(cb);
  }

  private setStatus(patch: Partial<EngineStatus>) {
    this.status = { ...this.status, ...patch };
    for (const cb of this.statusListeners) cb(this.status);
  }

  /** Connect to native engine (if server allows) or fall back to the bundled WASM worker. */
  init(): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit().finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  async reconnect() {
    this.teardown();
    this.setStatus({ state: 'connecting', error: undefined });
    return this.init();
  }

  private async doInit() {
    this.setStatus({ state: 'connecting', error: undefined });
    const forceWasm = new URLSearchParams(window.location.search).get('engine') === 'wasm';

    let info: NativeInfo | null = null;
    // Static deployments (GitHub Pages) have no native engine server — go straight to WASM.
    if (!forceWasm && !__STATIC_HOST__) {
      try {
        const res = await fetch(withBase('/api/engine-info'));
        if (res.ok) info = (await res.json()) as NativeInfo;
      } catch {
        info = null;
      }
    }

    if (info?.native) {
      try {
        await this.connectNative(info);
        return;
      } catch (err) {
        console.warn('[engine] native engine unavailable, falling back to WASM:', err);
        this.teardownTransport();
      }
    }
    try {
      await this.connectWasm();
    } catch (err) {
      this.teardownTransport();
      const message = err instanceof Error ? err.message : String(err);
      this.setStatus({ state: 'error', backend: null, error: `ไม่สามารถโหลดเอนจินได้: ${message}` });
      throw err;
    }
  }

  private async connectNative(info: NativeInfo) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/engine`);
    ws.onmessage = (ev) => this.handleLine(String(ev.data));
    ws.onclose = () => this.handleTransportClosed('การเชื่อมต่อกับเอนจินขาดหาย');
    ws.onerror = () => {
      /* onclose follows */
    };
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('เชื่อมต่อ native engine ไม่ทันเวลา')), 5000);
      ws.onopen = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
    this.transport = {
      send: (cmd) => ws.send(cmd),
      close: () => {
        ws.onclose = null;
        ws.onmessage = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      },
    };
    const threads = info.threads ?? 4;
    const hash = info.hash ?? 256;
    await this.handshake('native', { Threads: threads, Hash: hash }, 8000);
  }

  private async connectWasm() {
    const worker = new Worker(WASM_WORKER_URL);
    worker.onmessage = (ev) => {
      const data = ev.data;
      if (typeof data === 'string') this.handleLine(data);
    };
    worker.onerror = () => this.handleTransportClosed('Worker ของเอนจินหยุดทำงาน');
    this.transport = {
      send: (cmd) => worker.postMessage(cmd),
      close: () => worker.terminate(),
    };
    await this.handshake('wasm', { Hash: 64 }, 45000);
  }

  private async handshake(backend: EngineBackend, initialOptions: Record<string, string | number | boolean>, timeoutMs: number) {
    let idName = 'Stockfish 19';
    const options = new Set<string>();
    await this.waitFor('uci', (line) => {
      if (line.startsWith('id name ')) idName = line.slice(8).trim();
      if (line.startsWith('option name ')) {
        const m = line.match(/^option name (.+?) type /);
        if (m) options.add(m[1]);
      }
      return line.trim() === 'uciok';
    }, timeoutMs);
    this.options = options;
    this.optionCache = {};
    for (const [k, v] of Object.entries(initialOptions)) {
      if (this.options.has(k)) this.setOption(k, v);
    }
    await this.waitFor('isready', (line) => line.trim() === 'readyok', 15000);
    const threads = backend === 'native' ? Number(initialOptions.Threads ?? 1) : 1;
    const hash = Number(initialOptions.Hash ?? 16);
    this.ready = true;
    this.setStatus({
      state: 'ready',
      backend,
      name: idName || 'Stockfish 19',
      threads,
      hash,
      error: undefined,
    });
    this.pump();
  }

  private waitFor(sendCmd: string, isDone: (line: string) => boolean, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const waiter = {
        fn: (line: string) => {
          if (isDone(line)) {
            window.clearTimeout(timer);
            if (this.waiter === waiter) this.waiter = null;
            resolve();
          }
        },
      };
      const timer = window.setTimeout(() => {
        if (this.waiter === waiter) this.waiter = null;
        reject(new Error('เอนจินไม่ตอบสนอง'));
      }, timeoutMs);
      this.waiter = waiter;
      this.transport?.send(sendCmd);
    });
  }

  setOption(name: string, value: string | number | boolean) {
    this.optionCache[name] = value;
    this.transport?.send(`setoption name ${name} value ${value}`);
  }

  newGame() {
    this.transport?.send('ucinewgame');
  }

  private applySearchOptions(params: SearchParams) {
    const desired: Record<string, string | number | boolean> = {
      MultiPV: params.multipv ?? 1,
      'Skill Level': params.skill ?? 20,
      UCI_LimitStrength: params.limitStrength ? 'true' : 'false',
    };
    if (params.limitStrength) desired['UCI_Elo'] = params.elo ?? 3000;
    for (const [k, v] of Object.entries(desired)) {
      if (!this.options.has(k)) continue;
      if (this.optionCache[k] !== v) this.setOption(k, v);
    }
  }

  /** Queue an engine search. Cancel the returned handle to stop it early. */
  analyze(params: SearchParams): SearchHandle {
    let task!: Task;
    const promise = new Promise<SearchResult>((resolve) => {
      task = { params, resolve, cancelled: false, lines: new Map(), started: false };
    });
    this.queue.push(task);
    this.pump();
    return { promise, cancel: () => this.cancelTask(task) };
  }

  /** Cancel every queued search (useful when navigating quickly). */
  cancelQueued() {
    const queued = this.queue.splice(0);
    for (const task of queued) {
      task.cancelled = true;
      task.resolve({ bestmove: null, lines: [], cancelled: true });
    }
  }

  stopAll() {
    this.cancelQueued();
    if (this.current && this.running) {
      this.current.cancelled = true;
      this.transport?.send('stop');
    }
  }

  private cancelTask(task: Task) {
    if (task.cancelled) return;
    task.cancelled = true;
    if (this.current === task && this.running) {
      this.transport?.send('stop');
      return;
    }
    const idx = this.queue.indexOf(task);
    if (idx >= 0) {
      this.queue.splice(idx, 1);
      task.resolve({ bestmove: null, lines: [], cancelled: true });
    }
  }

  private pump() {
    if (!this.ready || this.running || !this.transport) return;
    let task = this.queue.shift();
    while (task && task.cancelled) {
      task.resolve({ bestmove: null, lines: [], cancelled: true });
      task = this.queue.shift();
    }
    if (!task) return;

    this.current = task;
    this.running = true;
    task.started = true;
    this.applySearchOptions(task.params);
    if (task.params.newGame) this.transport.send('ucinewgame');
    this.transport.send(`position fen ${task.params.fen}`);

    const go: string[] = ['go'];
    if (task.params.depth) go.push('depth', String(task.params.depth));
    if (task.params.movetime) go.push('movetime', String(task.params.movetime));
    if (!task.params.depth && !task.params.movetime) go.push('movetime', '500');
    if (task.params.searchmoves?.length) go.push('searchmoves', ...task.params.searchmoves);
    this.transport.send(go.join(' '));
  }

  private handleLine(rawLine: string) {
    const line = rawLine.replace(/\r$/, '').trim();
    if (!line) return;
    if (this.waiter) {
      this.waiter.fn(line);
      return;
    }
    if (line.startsWith('info ')) {
      this.handleInfo(line);
      return;
    }
    if (line.startsWith('bestmove')) {
      this.handleBestMove(line);
    }
  }

  private handleInfo(line: string) {
    const task = this.current;
    if (!task) return;
    if (!line.includes(' pv ') || !line.includes(' score ')) return;
    const tokens = line.split(/\s+/);
    const num = (key: string): number | undefined => {
      const i = tokens.indexOf(key);
      if (i < 0) return undefined;
      const v = Number(tokens[i + 1]);
      return Number.isFinite(v) ? v : undefined;
    };
    let score: RawScore | null = null;
    let bound = false;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] === 'score') {
        const type = tokens[i + 1];
        const value = Number(tokens[i + 2]);
        if ((type === 'cp' || type === 'mate') && Number.isFinite(value)) {
          score = { type, value };
          const next = tokens[i + 3];
          if (next === 'lowerbound' || next === 'upperbound') bound = true;
        }
        break;
      }
    }
    if (!score || bound) return;
    const pvIdx = tokens.indexOf('pv');
    if (pvIdx < 0) return;
    const depth = num('depth') ?? 0;
    const multipv = num('multipv') ?? 1;
    const info: EngineInfoLine = {
      multipv,
      depth,
      seldepth: num('seldepth'),
      score,
      pv: tokens.slice(pvIdx + 1),
      nodes: num('nodes'),
      nps: num('nps'),
      time: num('time'),
      hashfull: num('hashfull'),
    };
    const prev = task.lines.get(multipv);
    if (prev && prev.depth > info.depth) return;
    task.lines.set(multipv, info);
    if (task.params.onInfo) {
      try {
        task.params.onInfo(info, this.sortedLines(task));
      } catch (err) {
        console.error(err);
      }
    }
  }

  private sortedLines(task: Task): EngineInfoLine[] {
    return [...task.lines.values()].sort((a, b) => a.multipv - b.multipv);
  }

  private handleBestMove(line: string) {
    const task = this.current;
    const m = line.match(/^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/);
    const rawMove = m?.[1] ?? null;
    const bestmove = rawMove && rawMove !== '(none)' ? rawMove : null;
    const lines = task ? this.sortedLines(task) : [];
    const result: SearchResult = {
      bestmove,
      ponder: m?.[2],
      lines,
      cancelled: task?.cancelled ?? false,
    };
    this.current = null;
    this.running = false;
    task?.resolve(result);
    this.pump();
  }

  private handleTransportClosed(message: string) {
    if (!this.transport) return;
    const err = new Error(message);
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      // Let the waiter's timeout reject; clear transport so init can retry.
      void w;
    }
    this.ready = false;
    const pending = [this.current, ...this.queue].filter((t): t is Task => Boolean(t));
    this.current = null;
    this.queue = [];
    this.running = false;
    for (const t of pending) t.resolve({ bestmove: null, lines: [], cancelled: true });
    this.transport = null;
    this.setStatus({ state: 'error', error: message });
    void err;
  }

  private teardownTransport() {
    try {
      this.transport?.close();
    } catch {
      /* ignore */
    }
    this.transport = null;
    this.waiter = null;
    this.ready = false;
  }

  teardown() {
    this.stopAll();
    this.teardownTransport();
  }
}

let singleton: Engine | null = null;

export function getEngine(): Engine {
  if (!singleton) singleton = new Engine();
  return singleton;
}
