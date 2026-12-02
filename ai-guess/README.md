# AI Guess

ให้ LLM บน OpenRouter เป็นผู้ทดลองใน Annotator: ดูภาพทีละ checkpoint 10%, ทายคำภาษาอังกฤษ และตัดสินว่าคนหรือ AI วาด ใช้ **Pi Agent Core** (`@earendil-works/pi-agent-core`) โดยมีเฉพาะเครื่องมือของการทดลอง ไม่มี shell, browser, filesystem tool หรือเครื่องมืออ่านเฉลยให้โมเดล

ทุกไฟล์ของ runner, config, preview และผลอยู่ใน `ai-guess/` ไม่มีการแก้ไฟล์หรือข้อมูลผู้ทดลองคนใน `annotate-app/` และไม่ต้องเปิดเว็บ Annotator ระหว่างรัน

## TUI แบบ real-time

รันใน PowerShell / Windows Terminal จะเปิด dashboard อัตโนมัติ หรือใช้คำสั่งต่อไปนี้เพื่อระบุ TUI ชัดเจน:

```powershell
# ทดลองหน้าจอได้ทันที ไม่ต้องมี key และไม่เรียก API
npm run tui:demo

# รันโมเดลจริง หลังตั้ง OPENROUTER_API_KEY
npm run tui -- --model qwen/qwen3.8-27b --participant 1

# ทั้งสี่โมเดล ห้าลำดับต่อโมเดล ทำงานพร้อมกัน 4 sessions
npm run tui -- --model all --participant all --concurrency 4
```

หน้าจอแสดงโมเดล/participant/session ในคิว, trial ที่ทำเสร็จ, checkpoint และขั้นทายคำ/ตัดสินผู้วาด, คำทายล่าสุดพร้อมเปอร์เซ็นต์ที่ทาย, tool call ที่กำลังรับหรือเพิ่งเรียก, tokens รวม/เข้า/ออก, ค่าใช้จ่าย USD, จำนวน request และเวลารอ response พร้อมประวัติ tool calls ที่เลื่อนดูได้ แสดงแค่คำตอบของโมเดล ไม่แสดงเฉลยหรือแหล่งจริงของภาพ

ข้อมูลภาพ/สถานะและ tool calls อัปเดตตาม event ของ Pi ระหว่างรัน ส่วน tokens/ค่าใช้จ่ายอัปเดตเมื่อได้รับ usage หลังจบแต่ละ response ไม่ประมาณ tokens จากตัวอักษรที่ stream ค่าใช้จ่ายมีป้าย `provider reported`, `estimated`, `reported + estimated` หรือ `mock; no charge` ให้แยกที่มาชัดเจน ตัวเลขเป็นยอดสะสม **ของ session ปัจจุบัน** และต่อจากยอดที่บันทึกไว้เมื่อ resume

| ปุ่ม | การทำงาน |
| --- | --- |
| `Q` หรือ `Ctrl+C` | หยุด request ปัจจุบัน บันทึก checkpoint และไม่เริ่ม session ถัดไป |
| `Up` / `Down` | เลื่อนประวัติขึ้น/ลง |
| `Page Up` / `Page Down` | เลื่อนครั้งละ 8 รายการ |
| `End` | กลับไปติดตามรายการล่าสุด |
| `Left` / `Right` / `Tab` | เลือกดูรายละเอียด session อื่นในโหมด parallel |

## รันหลาย sessions พร้อมกัน

ค่าเริ่มต้น `--concurrency 4` รัน independent sessions พร้อมกันไม่เกินสี่งาน (หนึ่ง session = หนึ่งโมเดล × หนึ่ง participant, 60 trials) คิว `--model all --participant all` มี 20 sessions โดยเริ่มสี่โมเดลของ participant 1 พร้อมกันก่อน แล้วเติมงานที่เหลือเมื่อมีช่องว่าง ปรับได้ตั้งแต่ 1–20:

```powershell
npm run tui -- --model all --participant all --concurrency 4
# เพิ่มเป็น 8 ถ้า provider/account รองรับจำนวน request พร้อมกันได้
npm run tui -- --model all --participant all --concurrency 8
# กลับเป็นลำดับเดียว
npm run tui -- --model all --participant all --concurrency 1
# ทดสอบคิว parallel โดยไม่เรียก API
npm run tui -- --dry-run --model all --participant all --trials 2 --concurrency 4
```

TUI แสดง running sessions พร้อม checkpoint ของแต่ละงาน, จำนวนงานที่รอ/จบ/ล้มเหลว และยอด tokens/ค่าใช้จ่ายรวม เลือก session ด้วยลูกศรซ้าย/ขวาหรือ Tab เพื่อดูคำทาย, tool calls, ค่าใช้จ่าย และประวัติของงานนั้น รายละเอียดจะไม่กระโดดตาม event ของงานอื่น

**ภายในแต่ละ session ยังคงทำ trials และ checkpoints ตามลำดับ** เพราะโมเดลมีความจำจากภาพก่อนหน้า การแยกแต่ละ trial ไปทายพร้อมกันจะเปลี่ยนเงื่อนไขการทดลอง Storage, transcript, API context และผลลัพธ์แยกกันสำหรับทุก session รวมถึงงานของ participant หมายเลขเดียวกันในคนละโมเดล ไม่มีการส่งคำทายของ session อื่นเข้า context

กด Q / Ctrl+C จะหยุดและบันทึก **ทุกงานที่กำลังทำ** และไม่เริ่มงานที่รอ งานที่เจอ API error จะถูกเก็บเป็น error ส่วนงานอื่นทำต่อได้ ค่าใช้จ่ายจำกัด $5 เป็น **ต่อ session** ตาม config เดิม การเพิ่ม concurrency ไม่ลดจำนวน request และทำให้เกิดค่าใช้จ่ายพร้อมกันเร็วขึ้น หากเจอ rate limit ให้ลด `--concurrency` ไม่มีการ retry อัตโนมัติ

การอัปเดต runner เปลี่ยน harness hash ตามเดิม จึงไม่ resume checkpoint ของเวอร์ชันก่อนเพิ่ม parallel โดยข้ามการตรวจเงื่อนไข เริ่ม run ใหม่สำหรับเวอร์ชันนี้ และเก็บผลเดิมไว้ได้

TUI ปรับตามขนาด terminal; แนะนำอย่างน้อย 80 × 24 ตัวอักษร ที่ 40 × 12 จะลดพื้นที่ประวัติเพื่อเก็บ metrics หลักไว้ หน้าจอสุดท้ายค้างใน scrollback หลังจบ และคืน raw mode/cursor ให้ terminal ตามปกติ `npm start -- --resume '<output directory>'` เปิด TUI ได้เหมือนการเริ่ม run ใหม่

หาก pipe/redirect output จะใช้ข้อความธรรมดาอัตโนมัติ หรือระบุ `--no-tui` เองได้ `--tui` ต้องมี stdin/stdout เป็น interactive terminal สำหรับ demo มี `--demo-delay 500` เพื่อชะลอ mock response ให้อ่านทัน (0–5000 ms, เฉพาะ dry run) TUI dry run ใช้ค่าเริ่มต้น 250 ms ต่อ response

## เริ่มใช้งาน (PowerShell)

ต้องมี Node.js 22.16+ และ `../annotate-app/src/` จากโปรเจกต์นี้

```powershell
Set-Location 'C:\Users\themes\Documents\ChatGPT\Human AI Excercise\ai-guess'
npm ci
npm run dry-run -- --trials 2
```

Dry run ใช้ mock HTTP/SSE ผ่านตัว serialize request และอ่าน response จริงของ Pi แต่ **ไม่ส่ง network request ไม่ใช้ API key และไม่เสียเงิน** โมเดลจำลองส่งคำทายตัวอย่าง `example` ที่ 30%, เปิดภาพต่อจนถึง 100%, ยอมแพ้ แล้วเลือก human ทุกภาพ ผลมี `dryRun: true` และอยู่ใต้ `results/dry-run/` จึงไม่ใช่คะแนนของโมเดลจริง

ตั้ง key ใน environment ของ terminal หรือคัดลอก `.env.example` เป็น `.env` แล้วใส่ key ที่นั่น (ห้ามใช้ทั้งสองวิธีพร้อมค่าต่างกัน):

```powershell
$env:OPENROUTER_API_KEY = 'your-openrouter-api-key'
npm start -- --model qwen/qwen3.8-27b --participant 1 --trials 2
```

ตัวอย่างข้างบนเป็น smoke test สองภาพ การทดลองเต็มใช้ 60 ภาพต่อ participant:

```powershell
# โมเดลเดียว ลำดับเดียวกับผู้ทดลองคนหมายเลข 1
npm start -- --model qwen/qwen3.8-27b --participant 1

# สี่โมเดล แต่ละโมเดลทำห้าลำดับ รวม 300 ภาพ/โมเดล
npm start -- --model all --participant all

# ตรวจ catalog ปัจจุบันได้โดยไม่ใช้ key (เรียก public API)
npm start -- --list-models

# สร้างภาพตรวจ 10%, 50%, 100% ของ trial แรก
npm run preview
```

`--model all` อ่านรายการใน `models.json` ซึ่งตั้งไว้เป็น Qwen3.8 27B, Gemma 4 **31B**, Gemini 3.8 Flash และ GPT-6 Luna หากต้องการ Gemma 4 26B A4B ให้เปลี่ยน ID เป็น `google/gemma-4-26b-a4b-it` ก่อนเริ่มชุดทดลองใหม่

## กติกาและภาพที่โมเดลเห็น

`src/annotator.ts` bundle ไฟล์จริงของ Annotator ด้วย esbuild และ Svelte server compiler: `session.svelte.ts`, `plan.ts`, `render.ts` และ dataset เดิม เปลี่ยนเฉพาะ browser storage เป็น storage ในหน่วยความจำของ runner เพื่อให้ไม่แตะ localStorage ของคน ไม่ได้เขียนสำเนากติกาการให้คะแนนขึ้นใหม่

ภาพ PNG 400 × 400 ใช้ `prepare`/`drawPartial` เดิม อ่านขนาด, padding, ความหนาเส้น และสี `--ink` จาก Annotator จริง พื้นหลังขาว ไม่มีชื่อภาพ/ชื่อไฟล์/metadata เฉลย ส่งเป็น image content ให้ Pi แปลงเป็น `image_url` แบบ data URL ไปยัง OpenRouter ภาพเป็นภาพนิ่งเมื่อเปิดถึง checkpoint แล้ว ไม่มี animation หรือเวลาปากกาจากต้นฉบับ

| Tool | กติกา |
| --- | --- |
| `observe()` | ดูภาพและสถานะปัจจุบันซ้ำ ไม่เปิดเส้นเพิ่ม |
| `submit_guess({observation_id, answer})` | ทายได้หนึ่งครั้งต่อ checkpoint; ผิดเปิดเพิ่ม 10%; ถูกหรือทายผิดที่ 100% ไปขั้นตัดสินผู้วาด |
| `show_more({observation_id})` | เปิดเพิ่ม 10% โดยไม่ทาย ใช้ได้ก่อน 100% |
| `give_up({observation_id})` | ใช้ได้เมื่อ 100% เท่านั้น |
| `judge_source({observation_id, source})` | เลือก `human`/`ai` หลังจบการทาย แล้วไปภาพถัดไปทันที |

คะแนนใช้ exact match หลัง trim, ยุบช่องว่าง และ lowercase ตามฝั่งคน ไม่รับ synonyms/plurals/typos เพิ่ม Reject ตัวอักษรไทยเหมือน Annotator ผลลัพธ์ tool ให้แค่ภาพ, ประเภทคำ, เปอร์เซ็นต์, หมายเลข trial และ action ที่ทำได้ ไม่บอกคำเฉลยหรือแหล่งจริง ไม่ส่ง `drawingId`, `origin`, stroke coordinates, รายการคำ หรือแผนภาพในอนาคต ผลถูก/ผิดอนุมานจากการเปลี่ยนขั้นได้เท่ากับฝั่งคน

ทุก action ต้องใช้ `observation_id` ล่าสุด ซึ่งเปลี่ยนเมื่อสถานะเปลี่ยน เรียกหลาย tools ใน response เดียวจะถูกปฏิเสธทั้งชุด และใช้ sequential execution จึงไม่สามารถทายหลาย checkpoint โดยยังไม่เห็นภาพใหม่ได้

## ความจำและการเปรียบเทียบโมเดล

- แต่ละโมเดลเริ่ม session ใหม่สำหรับ participant แต่ละหมายเลข ลำดับภาพและ counterbalance ใช้ seeded plan เดียวกับคนหมายเลขนั้น
- เก็บข้อความ, คำทาย และ action ก่อนหน้าใน session; ส่ง **เฉพาะภาพล่าสุด** ในแต่ละ request ภาพเก่าถูกแทนด้วยข้อความว่าเอาออกแล้ว เป็นนโยบาย `session-text-latest-image` เดียวกันทุกโมเดล ไม่ reset ความจำทุกภาพและไม่ใช้ LLM ตัวอื่นสรุปประวัติ
- Prompt ไม่แจกรายการคำให้โมเดล ไม่มี memory ข้าม participant/ข้าม run
- `temperature: 0`, `thinkingLevel: low`, output limit 4096 tokens เป็นค่าเริ่มต้น ยกเว้น GPT-6 Luna ตั้ง `temperature: null` ใน model spec เพื่อไม่ส่งพารามิเตอร์ที่ endpoint ไม่รองรับ (ใช้ sampling ของโมเดลเอง) Model spec อื่น override temperature เป็นตัวเลขได้ Thinking level เป็นคำขอที่ Pi map ตามความสามารถโมเดล ไม่ได้แปลว่าทุกโมเดลใช้ reasoning budget เท่ากัน ตรวจ payload ที่บันทึกไว้ประกอบการรายงาน
- ไม่มี model fallback และปิด provider fallback ถ้าต้องการ pin ผู้ให้บริการด้วย ให้เพิ่ม `"providerOrder": ["ชื่อ provider จาก OpenRouter"]` ใน model spec แต่ละตัว ก่อนเริ่มชุดทดลองใหม่ ค่าเริ่มต้น OpenRouter ยังเลือก provider ให้แต่ละ request ได้
- `answerMs`/`judgeMs` ใช้ schema ของ Annotator เดิม แต่รวมเวลา network, inference, render และ runner จึงไม่ใช่เวลาคิดล้วนและไม่ควรเทียบ reaction time กับคนโดยตรง
- การทดลองจำนวนไม่ครบ 60 ภาพใช้ตรวจระบบ ผล accuracy ที่ export เป็นสัดส่วน 0–1 และเฉลี่ยเปอร์เซ็นต์ที่เห็นเฉพาะภาพที่ทายถูก แยกสถานะ incomplete/error ออกจากการทายผิด

## ผลลัพธ์และ resume

```text
results/
  live/                         # โมเดลจริงเท่านั้น
    qwen__qwen3.8-27b/
      participant-1/
        <timestamp-and-run-id>/
          results.json          # metadata/config + records เฉลยสำหรับผู้จัด
          results.csv           # หนึ่งแถวต่อ trial ที่จบครบทั้งสองคำถาม
          summary.json          # accuracy, จำนวน trial, tokens และ cost
          checkpoint.json       # state + transcript สำหรับ resume
          events.jsonl          # request payload, response และ tool log
          images/<sha256>.png   # ภาพที่ส่งให้โมเดล ใช้ hash เชื่อมกับ log
  dry-run/                      # ข้อมูล mock แยกจากคะแนนจริง
  tests/                        # artifacts จาก automated tests
```

ไฟล์ `results.json`/CSV/checkpoint มีเฉลยสำหรับผู้จัดเท่านั้น **ไม่ถูกป้อนกลับให้โมเดล** Request audit เก็บข้อความและ tool schemas ตามที่ส่งจริง ส่วน bytes ของภาพแทนด้วย SHA-256 ที่หา PNG ได้จาก `images/` ไม่บันทึก authorization headers หรือ key

บันทึก attempt count ก่อนเรียก API และ commit state/transcript หลังจบแต่ละ turn กด Ctrl+C เพื่อหยุดอย่างเรียบร้อย หาก request มีปัญหา เก็บสถานะ `error` และหยุดโดยไม่เปลี่ยน trial ที่ยังตอบไม่ครบให้กลายเป็นคำตอบผิด:

```powershell
npm start -- --resume 'results/live/qwen__qwen3.8-27b/participant-1/<run-id>'
```

Resume อ่าน mode, model, participant และ trial count จาก checkpoint ไม่ต้องส่ง flags เหล่านั้นซ้ำ ตรวจ hash ของ dataset, Annotator, runner, dependency lockfile, prompt และ config ก่อนต่อ ถ้าเปลี่ยนจะปฏิเสธเพื่อไม่ปนเงื่อนไขการทดลอง ต้องเริ่ม run ใหม่แทน มี process lock กันการเปิด run เดียวซ้อนกัน

ถ้าเครื่องดับก่อน commit turn ล่าสุด อาจต้องเรียก API สำหรับ turn นั้นใหม่และเสียค่า request ซ้ำได้ แต่ records ที่ commit แล้วจะไม่ถูกตอบซ้ำ ค่าใช้จ่ายของ request ที่ไม่มี response อาจไม่ถูกรายงานกลับมา

ค่าจำกัดเริ่มต้นใน `models.json`: 1,500 requests/session, 40 turns/trial, $5/session และ timeout 120 วินาที/request ไม่มี automatic retry การเช็ก cost ใช้ usage ที่ provider ส่งกลับ หรือประมาณจาก catalog และหยุดก่อน request ถัดไป จึง **ไม่ใช่ hard billing cap** และอาจเกินด้วยค่า request ล่าสุด หากตั้ง `--model all --participant all` จะมี 20 sessions แต่ละ session มี limit ของตัวเอง

## ตรวจสอบ

```powershell
npm run check
npm test
```

Tests ครอบคลุมกติกาทายถูก/ผิด/ยอมแพ้, phase guards, stale observation, แผนทั้งห้าคน, ภาพ PNG checkpoint ที่ส่งออก, payload ไม่มีข้อมูลเฉลย, Pi/OpenRouter serialization สำหรับสี่โมเดล, HTTP failure + resume และ request limit ใช้ mock transport เท่านั้น ไม่มีคะแนนจากโมเดลจริงถูกสร้างโดย tests

TUI tests ตรวจ event/usage ที่แสดง, คำทายและ checkpoint, layout ที่ 40/60/80/120 columns, terminal escape injection, การเลื่อน/resize/คืน terminal, abort + resume และยืนยันว่า display callback ที่ผิดพลาดไม่เปลี่ยนผลทดลอง ภาพ preview จาก Dashboard จริงสร้างใหม่ได้ด้วย `npx tsx scripts/capture-tui.ts` (mock run)

### ถ้า OpenRouter แจ้ง 404 “No endpoints found that can handle the requested parameters”

Runner ไม่ส่ง `parallel_tool_calls` เพราะ endpoint บางตัวไม่ประกาศรองรับแม้ตั้งเป็น `false` และจะถูก `require_parameters: true` คัดออก การบังคับหนึ่ง action ต่อ response ยังคงทำใน runner ด้วย batch guard และ observation ID ไม่ได้อาศัยพารามิเตอร์ API ตัวนี้ การตรวจ catalog ก่อนเริ่ม run ตรวจชุด parameters ระดับ endpoint รวม temperature ด้วย ไม่ได้ตรวจแค่ว่าชื่อโมเดลรองรับ tools

หาก run เดิมล้มเหลวตั้งแต่ request แรกและยังไม่มีคำตอบ ให้เริ่ม run ใหม่หลังแก้เวอร์ชัน เก็บ log เดิมไว้ได้ ไม่ต้องลบข้อมูลใด ๆ Checkpoint ของเวอร์ชันเก่าจะไม่ผ่าน hash check สำหรับ resume ตามนโยบายเดิม

ทดสอบการเชื่อมต่อจริงแบบหนึ่ง response ต่อโมเดลได้ด้วยคำสั่งนี้ (มีค่า API เล็กน้อย ใช้ภาพ 10% จริง แต่ไม่ execute tool หรือสร้าง trial records):

```powershell
npx tsx scripts/probe-openrouter.ts --model all
```

รายงานอยู่ใต้ `results/diagnostics/` แยกจากผลทดลอง Routing tests ใช้ parameters ของ request ที่ล้มเหลวจริงและ snapshot ของ public endpoint catalog เพื่อกันปัญหาเดิมกลับมา

การเพิ่ม TUI เปลี่ยน hash ของ harness/dependencies ตามนโยบายเดิม จึง resume checkpoint จากเวอร์ชันก่อนเพิ่ม TUI ไม่ได้ ให้เก็บผลเดิมและเริ่ม run ใหม่

เอกสารอ้างอิง: [Pi Agent Core](https://github.com/badlogic/pi-mono/tree/main/packages/agent), [Pi AI](https://github.com/badlogic/pi-mono/tree/main/packages/ai), [OpenRouter tool calling](https://openrouter.ai/docs/guides/features/tool-calling)

## Gemini ผ่าน Google Cloud Vertex AI

ใช้ `models-vertex-64k.json` กับ Pi provider `google-vertex` เพื่อส่งภาพไปยัง Gemini โดยตรงด้วย Application Default Credentials (ADC) ค่า `vertex.project` และ `vertex.location` ระบุโปรเจกต์และตำแหน่งปลายทางของคำขอ บัญชี ADC ต้องมีสิทธิ์เรียก Vertex AI ในโปรเจกต์ที่เปิด billing และ API แล้ว

จาก CMD ในโฟลเดอร์ ai-guess:

```cmd
npm run tui -- --continue --config models-vertex-64k.json --participant all --concurrency 5
```

แต่ละ session มี 60 trials ค่าเริ่มต้นของ config นี้คือ thinking ระดับ medium, output สูงสุด 65,536 tokens ต่อ request และวงเงินประมาณ $8 ต่อ session ตัวรันคำนวณค่าใช้จ่ายจาก usage กับราคาใน Pi catalog ส่วนยอดเรียกเก็บจริงดูได้ที่ Google Cloud Billing ผลอยู่ใน `results/live/vertex__gemini-3.8-flash/` หากต้องการทดสอบแบบออฟไลน์ใช้ `npm run dry-run -- --config models-vertex-64k.json --trials 1` ซึ่งเรียก SDK ผ่าน mock stream บนเครื่อง
