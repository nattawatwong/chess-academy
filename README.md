# ♞ Chess Academy — เว็บเรียนหมากรุกสากลกับ Stockfish 19

**🌐 เล่นออนไลน์ได้ทันที (ฟรี ไม่ต้องติดตั้ง): https://nattawatwong.github.io/chess-academy/**
**📦 ซอร์สโค้ด: https://github.com/nattawatwong/chess-academy**

เว็บไซต์สอนเล่นหมากรุกสากลตั้งแต่ศูนย์ เป็นภาษาไทยทั้งหมด พร้อมเอนจินหมากรุกที่แข็งแกร่งที่สุดในโลกอย่าง **Stockfish 19** ฝังอยู่ในเว็บ — ใช้ทั้งเล่นกับผู้เรียน วิเคราะห์เกม และเป็นโค้ชส่วนตัว

- **เว็บออนไลน์ (GitHub Pages):** ใช้ Stockfish 19 Lite เวอร์ชัน WASM ทำงานในเบราว์เซอร์ผู้ใช้โดยตรง ไม่ต้องมีเซิร์ฟเวอร์
- **รันในเครื่อง (ตามหัวข้อถัดไป):** ใช้ Stockfish 19 ตัวเต็มแบบ native หลายเธรด เร็วที่สุด

## ฟีเจอร์หลัก

| ส่วน | รายละเอียด |
| --- | --- |
| **เรียนจากศูนย์** (`/learn`) | 11 บทเรียน 73 ขั้น ครอบคลุม 3 หมวด: พื้นฐานที่ต้องรู้ → แทกติกและกลยุทธ์ → ลงสนามจริง แต่ละขั้นมีกระดานโต้ตอบ ทั้งอ่าน ทำแบบทดสอบ และเดินหมากตาม |
| **โจทย์ tactic** (`/puzzles`) | 30 ข้อจากฐานข้อมูล Lichess (คัดเกรด ง่าย/กลาง/ยาก อย่างละ 10) พร้อมคำใบ้ ลูกศรชี้แนวทาง ดูเฉลย และคำอธิบายภาษาไทยทุกข้อ |
| **เล่นกับ Stockfish 19** (`/play`) | 8 ระดับความแข็งแกร่ง ตั้งแต่ ~500 ELO ถึงเต็มพลัง เล่นได้ทั้งฝ่ายขาว/ดำ มีแถบประเมิน โหมดโค้ชวิเคราะห์ทุกตาที่เดิน คำใบ้ ย้อนกลับ และเลือกตัวหมากเลื่อนขั้น |
| **วิเคราะห์เกม** (`/analysis`) | วาง PGN หรือ FEN เพื่อดูค่าประเมินและแนวเดินที่ดีที่สุด 3 แนวทางแบบสด ๆ รีวิวทั้งเกมบอกความแม่นยำรายฝ่าย ป้ายคุณภาพทุกตา (ดีที่สุด/พลาด/พลาดร้ายแรง) และโอกาสชนะก่อน–หลังเดิน |
| **เล่นจบแล้วส่งต่อวิเคราะห์** | เมื่อจบเกมกับ AI กดปุ่มเดียวเพื่อส่งเกมนั้นไปหน้ารีวิวอัตโนมัติ |
| **ติดตามความคืบหน้า** | ระบบ progress ติดตามบทเรียนเป็นรายขั้น: ทำแล้วกี่ขั้นจากกี่ขั้น (แสดงเป็นแถบแบ่งขั้นและเปอร์เซ็นต์), ความคืบหน้ารวมทั้งหลักสูตรแบบรายขั้น, ความคืบหน้าแต่ละช่วง/แต่ละบท, บทที่ค้างไว้ล่าสุดพร้อมปุ่มเรียนต่อ (เช่น "ขั้นที่ 2 จาก 6") — แสดงทั้งในหน้าหลักสูตร หน้าแรก และหน้าบทเรียน จบบทเรียนได้เมื่อทำครบทุกขั้นเท่านั้น (ถ้าข้ามขั้น ระบบจะพากลับไปขั้นที่ยังไม่ได้ทำ) เก็บใน `localStorage` ของเบราว์เซอร์ ไม่ต้องสมัครสมาชิก และรองรับข้อมูลความคืบหน้าเดิมโดยอัตโนมัติ |

## เริ่มต้นใช้งาน (โหมดใช้งานจริง)

ต้องมี **Node.js 20 ขึ้นไป** (ทดสอบกับ Node 26)

```bash
npm install
npm run fetch-engine   # ดาวน์โหลด Stockfish 19 ตัวเต็ม (~100 MB) ครั้งเดียว (ไม่บังคับ)
npm run build
npm start
```

เปิดเบราว์เซอร์ที่ **http://127.0.0.1:8787**

> - ไฟล์ไบนารี Stockfish 19 ไม่ได้เก็บไว้ใน Git (ใหญ่เกินไป) — `npm run fetch-engine` จะดาวน์โหลดรุ่นทางการ `sf_19` สำหรับ OS ของคุณจาก GitHub Release ของ Stockfish มาไว้ที่ `engine/` ให้อัตโนมัติ (Windows / macOS / Linux)
> - ถ้าไม่รัน `fetch-engine` ระบบจะสลับไปใช้ Stockfish 19 Lite เวอร์ชัน WASM ในเบราว์เซอร์ให้เองโดยอัตโนมัติ — ใช้งานได้ครบทุกฟีเจอร์เพียงแต่ช้ากว่า

## โหมดพัฒนา

```bash
npm run dev:all
```

คำสั่งนี้จะเปิดพร้อมกันสองอย่าง:

- Vite dev server ที่ http://localhost:5173 (hot reload)
- API/WebSocket server ที่ http://127.0.0.1:8787 (Vite proxy `/api` และ `/ws` ไปให้)

หรือแยกสั่งก็ได้: `npm run dev` (หน้าเว็บ) และ `npm run server` (เอนจิน)

## สคริปต์ทั้งหมด

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | เปิด Vite dev server |
| `npm run server` / `npm start` | เปิดเซิร์ฟเวอร์ Express + WebSocket และเสิร์ฟไฟล์จาก `dist/` |
| `npm run dev:all` | เปิดทั้ง dev server และ API server พร้อมกัน |
| `npm run build` | build หน้าเว็บลง `dist/` (สำหรับรันกับเซิร์ฟเวอร์ในเครื่อง) |
| `npm run build:pages` | build เวอร์ชัน static สำหรับ GitHub Pages (WASM ล้วน + base path ตามชื่อ repo จาก git remote) |
| `npm run deploy` | build เวอร์ชัน static แล้ว publish ขึ้น branch `gh-pages` (เว็บออนไลน์อัปเดตทันที) |
| `npm run fetch-engine` | ดาวน์โหลด Stockfish 19 ตัวเต็มทางการมาไว้ที่ `engine/` (ใช้ `-- --force` เพื่อเขียนทับ) |
| `npm run preview` | พรีวิวไฟล์ที่ build แล้วด้วย Vite |
| `npm run typecheck` | ตรวจสอบ TypeScript |
| `npm run validate` | ตรวจความถูกต้องของบทเรียนและโจทย์ทุกข้อ (ฟีเจอร์กระดาน/คำตอบ/แนวทางแก้) |
| `npm run e2e` | รันการทดสอบ E2E ด้วย Chrome จริง (ต้อง `npm run build` ก่อน) |

## เว็บออนไลน์และการ Deploy ขึ้น GitHub Pages

เว็บนี้ถูกออกแบบให้ deploy ขึ้น **GitHub Pages ได้ฟรี** โดยไม่ต้องมีเซิร์ฟเวอร์:

- ตัวเว็บออนไลน์ถูกเสิร์ฟจาก branch **`gh-pages`** (ไฟล์ static ที่ build แล้วทั้งหมดอยู่ในนั้น) ส่วนโค้ดต้นฉบับอยู่ใน branch `main`
- เมื่อแก้โค้ดหรือเนื้อหาและต้องการอัปเดตเว็บออนไลน์ ให้รัน:

```bash
npm run deploy
```

คำสั่งนี้จะ:

1. build เวอร์ชัน static (เอนจิน WASM ล้วน + `STATIC_HOST=1` เพื่อไม่ให้เรียก API ของเซิร์ฟเวอร์ native)
2. กำหนด `BASE_PATH` เป็น `/<ชื่อ-repo>/` ให้อัตโนมัติจาก git remote `origin` (หรือ `/` ถ้า repo ชื่อ `<user>.github.io`)
3. สร้าง commit ใหม่จากโฟลเดอร์ `dist/` (มี `.nojekyll` และ `404.html`) แล้ว push ขึ้น branch `gh-pages` — โดยไม่แตะ working tree หรือ branch `main`
4. GitHub Pages จะ build และอัปเดตเว็บให้ภายในไม่กี่สิบวินาที

ลิงก์ลึก (deep link) เช่น `/learn/board-basics` ใช้งานได้แม้กด refresh เพราะตอน build จะสร้าง `dist/404.html` ที่พา path เดิมกลับมาหลัง redirect

**เปิด Pages ครั้งแรก (ทำครั้งเดียวต่อ repo):**

1. สร้าง repo บน GitHub แล้ว push โค้ดจาก `main`:

```bash
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
npm run deploy
```

2. ไปที่ repo → **Settings → Pages** → Source เลือก **Deploy from a branch** → Branch: **`gh-pages`** / **`/ (root)`** → Save (หรือใช้ GitHub CLI: `gh api -X PUT repos/<user>/<repo>/pages -f build_type=legacy -f source[branch]=gh-pages -f 'source[path]=/'`)

จากนั้นเว็บจะพร้อมที่ `https://<user>.github.io/<repo>/` (เช่น https://nattawatwong.github.io/chess-academy/)

ทดสอบ build แบบ static ในเครื่องได้ด้วย `npm run build:pages` โดยไม่ push ขึ้น GitHub

> บน GitHub Pages เอนจินคือ **Stockfish 19 Lite WASM** ที่ทำงานในเบราว์เซอร์ผู้ใช้ (โหลดครั้งแรก ~1.8 MB) — หน้ากระดานและแถบด้านข้างจะแสดงป้าย `WASM` ให้ทราบเสมอ

## เอนจิน Stockfish 19

### Native (ค่าเริ่มต้นเมื่อรันในเครื่อง)

- ไฟล์: `engine/stockfish.exe` (Windows) หรือ `engine/stockfish` (macOS/Linux) — Stockfish 19 official release `sf_19` (universal build)
- ดาวน์โหลดอัตโนมัติด้วย `npm run fetch-engine` (ไฟล์ไบนารีอยู่ใน `.gitignore` จึงไม่ถูกเก็บใน Git)
- `server/index.mjs` เปิด WebSocket ที่ `/ws/engine` และ spawn เอนจิน 1 ตัวต่อผู้ใช้ 1 คน
- ตั้งค่าเริ่มต้น: เธรด `min(12, 60% ของคอร์ CPU)` และแฮช 256 MB
- ตรวจสอบสถานะได้ที่ `GET /api/engine-info`

### WASM (สำรองอัตโนมัติ)

- ไฟล์: `public/engine/stockfish-19-lite-single.js` + `.wasm` (Stockfish 19 Lite แบบ single-thread)
- ใช้เมื่อ: ไม่พบไฟล์ `engine/stockfish.exe` หรือตั้ง `ENGINE_MODE=wasm`
- บังคับใช้เฉพาะผู้ใช้คนนั้นได้ด้วยการเพิ่ม `?engine=wasm` ท้าย URL เช่น `http://127.0.0.1:8787/play?engine=wasm`
- หน้ากระดานแสดงป้ายบอกเสมอว่าขณะนี้ใช้เอนจินแบบใด

### ความลึกในการวิเคราะห์

| งาน | Native | WASM |
| --- | --- | --- |
| วิเคราะห์สด (3 แนวทาง) | depth 18 | depth 10 |
| รีวิวทั้งเกม (ทุกตา) | depth 13 | depth 8 |
| โค้ชระหว่างเล่น | depth 12 | depth 7 |

### ตัวแปรแวดล้อม (Environment variables)

| ชื่อ | ค่าเริ่มต้น | ความหมาย |
| --- | --- | --- |
| `PORT` | `8787` | พอร์ตของเซิร์ฟเวอร์ |
| `HOST` | `127.0.0.1` | แอดเดรสที่เซิร์ฟเวอร์ผูก (ถ้าต้องการให้เครื่องอื่นในวง LAN เข้าถึง ใช้ `0.0.0.0`) |
| `ENGINE_MODE` | – | ตั้งเป็น `wasm` เพื่อปิดการใช้ไบนารี native ทั้งหมด |
| `STOCKFISH_PATH` | `engine/stockfish.exe` | ตำแหน่งไฟล์ไบนารี Stockfish (relative กับโฟลเดอร์โปรเจกต์) |
| `API_PORT` | `8787` | พอร์ตของ API server ตอนใช้ `npm run dev:all` |
| `BASE_PATH` | `/` | base path ตอน build เช่น `/chess-academy/` (`npm run build:pages` / `npm run deploy` ตั้งให้อัตโนมัติจากชื่อ repo) |
| `STATIC_HOST` | – | ตั้งเป็น `1` ตอน build เพื่อข้ามการเรียก `/api/engine-info` และใช้ WASM ทันที (สำหรับ static host) |

> เซิร์ฟเวอร์อนุญาตเฉพาะคำสั่งวิเคราะห์มาตรฐานของ UCI และบล็อกคำสั่งที่เขียนไฟล์/โหลด eval file ผ่าน WebSocket

## โครงสร้างโปรเจกต์

```text
chess-academy/
├─ engine/                  # LICENSE + AUTHORS ของ Stockfish (ไฟล์ .exe ไม่อยู่ใน Git — ใช้ npm run fetch-engine)
├─ public/
│  ├─ engine/               # Stockfish 19 Lite WASM (fallback)
│  ├─ fonts/                # Anuphan + Noto Serif Thai (โหลดในเครื่อง ไม่พึ่ง CDN)
│  ├─ pieces/               # ตัวหมาก Cburnett SVG (12 ไฟล์)
│  └─ favicon.svg
├─ server/index.mjs         # Express + WebSocket → Stockfish UCI proxy
├─ src/
│  ├─ components/           # Board, EvalBar, Layout, Modal
│  ├─ context/              # EngineContext (สถานะเอนจินทั้งแอป)
│  ├─ data/
│  │  ├─ lessons/           # l01.ts–l11.ts + index.ts
│  │  └─ puzzles.ts         # โจทย์ 30 ข้อ (สร้างจาก build-puzzles.mjs)
│  ├─ lib/                  # engine.ts (UCI client), chess-utils, review, levels, progress, router, sounds, pv
│  ├─ pages/                # Home, Learn, Lesson, Puzzles, Play, PlayGame, Analysis (+ analysis/ panels)
│  └─ styles/               # base, layout, board, pages, play
├─ scripts/
│  ├─ e2e.mjs               # การทดสอบ E2E ด้วย Playwright + Chrome
│  ├─ validate-content.mjs  # ตรวจบทเรียนและโจทย์
│  ├─ dev.mjs               # รัน dev server + API server พร้อมกัน
│  ├─ build-pages.mjs       # build เวอร์ชัน static สำหรับ GitHub Pages
│  ├─ deploy-pages.mjs      # build + push ขึ้น branch gh-pages (npm run deploy)
│  ├─ fetch-engine.mjs      # ดาวน์โหลด Stockfish 19 official binary สำหรับ OS ที่รัน
│  ├─ pick-puzzles.mjs      # คัดโจทย์จากฐานข้อมูล Lichess
│  ├─ verify-selected-puzzles.mjs
│  ├─ build-puzzles.mjs     # สร้าง src/data/puzzles.ts
│  └─ puzzle-notes.json     # คำอธิบาย/คำใบ้ภาษาไทยของโจทย์แต่ละข้อ
├─ index.html
├─ LICENSE                  # GPL-3.0 (สอดคล้องกับ Stockfish ที่ฝังอยู่ในเว็บ)
└─ package.json
```

## การเพิ่มหรือแก้ไขเนื้อหา

- **บทเรียน**: แก้ไฟล์ใน `src/data/lessons/l01.ts` … `l11.ts` แต่ละขั้นเป็น `kind: 'read' | 'quiz' | 'move'`
- **โจทย์**: แก้ข้อความไทยใน `scripts/puzzle-notes.json` แล้วสร้างใหม่ด้วย `node scripts/build-puzzles.mjs <candidates.json> scripts/puzzle-notes.json src/data/puzzles.ts` (ต้องเตรียม `<candidates.json>` จาก `pick-puzzles.mjs`)
- หลังแก้ไขทุกครั้ง รัน `npm run validate` เพื่อตรวจว่าตำแหน่ง FEN, คำตอบ และแนวทางแก้ยังถูกต้องทั้งหมด

## การทดสอบ

```bash
npm run typecheck
npm run validate
npm run build
npm run e2e
```

`npm run e2e` จะ:

1. ตรวจว่ามี Chrome หรือ Edge ในเครื่อง (หรือกำหนดเองผ่าน `CHROME_PATH`)
2. เปิดเซิร์ฟเวอร์ทดสอบของตัวเองที่พอร์ต 8799 (override ด้วย `E2E_PORT`) — ไม่กระทบเซิร์ฟเวอร์ที่คุณรันอยู่
3. ทดสอบ 8 กลุ่ม: เส้นทางทั้ง 6 หน้า + 404, บทเรียนครบวงจร, ระบบความคืบหน้าบทเรียน (บันทึกรายขั้น แสดงผลในหน้าหลักสูตร/หน้าแรก และรองรับข้อมูลรูปแบบเก่า), โจทย์ tactic (คำใบ้ → แก้สำเร็จ), เล่นกับ AI (คำใบ้ → โค้ช → ย้อนกลับ → ยอมแพ้ → ส่งต่อวิเคราะห์), วิเคราะห์ PGN (รีวิวทั้งเกม 33 ตา) + นำเข้า FEN + เดินหมากสด, WASM fallback และเลย์เอาต์มือถือ 390px

ทดสอบกับเว็บที่ deploy ไว้แล้วได้โดยไม่ต้องเปิดเซิร์ฟเวอร์ทดสอบ:

```bash
# macOS / Linux / Git Bash
E2E_BASE_URL=https://your-site.example npm run e2e

# Windows PowerShell
$env:E2E_BASE_URL="https://your-site.example"; npm run e2e
```

## เครดิตและสัญญาอนุญาต

- **Chess Academy** (โค้ดและเนื้อหาภาษาไทย) — GPL-3.0 (ดูไฟล์ `LICENSE`)
- **Stockfish 19** — GPLv3 · https://stockfishchess.org (สำเนาอยู่ที่ `engine/LICENSE-Stockfish.txt` และ `engine/AUTHORS-Stockfish.txt`)
- **stockfish.js / Stockfish 19 Lite WASM** — GPLv3 (`public/engine/LICENSE-Stockfish.js.txt`)
- **ตัวหมาก Cburnett** — CC BY-SA 3.0 (Wikimedia Commons)
- **ฟอนต์ Anuphan และ Noto Serif Thai** — SIL Open Font License 1.1
- **โจทย์จาก Lichess puzzle database** — CC0 (คำอธิบาย คำใบ้ และชื่อโจทย์ภาษาไทยเป็นเนื้อหาที่เขียนขึ้นใหม่)
- **ไลบรารี**: React (MIT), chess.js (BSD-2-Clause), Express (MIT), ws (MIT), lucide-react (ISC), Vite (MIT)
