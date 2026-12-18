// 이 파일은 안 고쳐도 됩니다. 고칠 곳은 functions/_config.js 입니다.
//
// 하는 일: _config.js 의 설정으로 지시문을 만들어 Workers AI 에 보내고,
//          「답」 또는 「되물음」 중 하나를 돌려줍니다.
//
// 저장하지 않습니다. 사용자가 보낸 글을 로그에 남기지 않습니다.
// 이 줄을 지우려면 AGENTS.md 의 금지 항목도 같이 고치세요.

import { 대상, 하는일, 기준, 멈춤, 모델, 진단목록, 양식지시, 약어 } from "../_config.js";

const 지시문 = `당신은 아래 사람을 위해 일합니다.

[쓰는 사람]
${대상.trim()}

[해야 할 일]
${하는일.trim()}

[잘된 것의 기준]
${기준.map((c, i) => `${i + 1}. ${c}`).join("\n")}

[멈추는 지점]
${멈춤.trim()}

멈추는 판단은 규칙이 이미 끝냈습니다. 되묻지 말고 언제나 초안이나 요청에 대한 답을 씁니다.
status 는 언제나 "answer", text 에는 한국어 답변을 적습니다.
text 는 언제나 문자열 하나입니다.`;

// 모델이 스키마를 지키게 한다.
const 스키마 = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["answer"] },
    text: { type: "string" },
  },
  required: ["status", "text"],
};

// 무엇이 오든 사람이 읽을 문자열 하나로 만든다.
function 글로(x) {
  if (x === null || x === undefined) return "";
  if (typeof x === "string") return x;
  if (typeof x === "number" || typeof x === "boolean") return String(x);
  if (Array.isArray(x)) return x.map(글로).filter(Boolean).join("\n");
  if (typeof x === "object") {
    for (const k of ["text", "response", "output_text", "content", "message"]) {
      const v = x[k];
      if (typeof v === "string" && v.trim()) return v;
      if (v && typeof v === "object") { const t = 글로(v); if (t) return t; }
    }
    try { return JSON.stringify(x); } catch { return ""; }
  }
  return "";
}

function 객체로(x) {
  if (x && typeof x === "object" && !Array.isArray(x)) return x;
  if (typeof x === "string") {
    const s = x.indexOf("{"), e = x.lastIndexOf("}");
    if (s !== -1 && e > s) { try { return JSON.parse(x.slice(s, e + 1)); } catch { return null; } }
  }
  return null;
}

// 답에 나온 간호진단 이름이 _config.js 의 진단목록에 있는지 코드로 다시 확인한다.
// AI가 목록을 어겨도 학생이 알아챌 수 있게, 없으면 경고 한 줄을 붙인다.
const 정규화 = (t) => t.replace(/\s+/g, "").replace(/[()（）]/g, "");
const 목록집합 = new Set(진단목록.map(정규화));

function 진단검사(본문) {
  const 시작 = 본문.indexOf("【간호진단");
  if (시작 === -1) return [];
  const 다음 = 본문.indexOf("【", 시작 + 1);
  const 칸 = 본문.slice(시작, 다음 === -1 ? undefined : 다음);
  const 어긋남 = [];
  for (const 줄 of 칸.split("\n").slice(1)) {
    const m = 줄.match(/^\s*[-•\d.]+\s*(.+?)\s*(—|–|-{1,2}\s|:\s*관련|\(|$)/);
    if (!m) continue;
    const 이름 = m[1].replace(/\(후보\)/g, "").trim();
    if (!이름 || 이름.startsWith("목록에 없음")) continue;
    if (!목록집합.has(정규화(이름))) 어긋남.push(이름);
  }
  return 어긋남;
}

// 개인정보 1차 멈춤 — AI 판단에 맡기지 않고 규칙으로 먼저 거른다.
// 같은 입력이면 언제나 같은 결과가 나오게 하려는 것. 찾으면 AI를 부르지 않는다(한도도 아낌).
const 성씨 = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉";
const 이름아님 = new Set([
  "고혈압","심부전","심근경색","심정지","신부전","위절제","위궤양","위출혈","장폐색","장출혈","유방암","이식편",
  "전신성","정상인","노인성","소아과","성인병","간경화","구강암","방광암","하지정","대상자","보호자","주치의",
  "남성","여성","남자","여자","노인","소아","성인","정상","전신","해당","담당","이번","오늘","내일","어제",
  "선생","원장","부장","과장","실장","주임","조교","반장","회장","사장","차장","수간","간호","보호",
  "어머","아버","어머니","아버지","할머니","할아버지","고객","대표","주치","전공","인턴","레지",
]);
function 개인정보찾기(글) {
  const 규칙 = [
    [/(병록|등록|환자|차트|입원)\s*번호/, "병록번호"],
    [/\d{6}\s*-\s*[1-4]/, "주민등록번호"],
    [/(생년월일|생일|출생)\s*[:：]?\s*\d/, "생년월일"],
    [/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/, "연락처"],
    [/\d{7,}/, "긴 번호(병록번호 등)"],
    [/\d{3,4}\s*호(실)?(?![가-힣])/, "병실 호수"],
    [/이름\s*(은|는|:|：)\s*[가-힣]{2,4}/, "이름"],
  ];
  for (const [식, 종류] of 규칙) {
    const m = 글.match(식);
    if (m) return { 종류, 찾은것: m[0] };
  }
  // 성 + 두 글자 + 환자/님/씨  (예: 김영희 환자, 박지민님)
  const 이름식 = new RegExp(`(^|[^가-힣])([${성씨}][가-힣]{1,2})\\s*(환자|님|씨)(?![가-힣])`, "g");
  for (const m of 글.matchAll(이름식)) {
    if (!이름아님.has(m[2])) return { 종류: "이름", 찾은것: (m[2] + " " + m[3]).trim() };
  }
  return null;
}

// 브라우저가 들고 있던 앞선 대화. 서버는 저장하지 않고, 이번 호출에만 쓴다.
function 기록정리(x) {
  if (!Array.isArray(x)) return [];
  return x
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
    .slice(-6)
    .map((t) => ({ role: t.role, content: t.content.slice(0, 3000) }));
}

// ── 다른 나라 말 고치기 ──────────────────────────────────
// 모델이 가끔 한자(冰敷)·일본 글자·다른 나라 단어(hareket)를 섞는다.
// ① 자주 나오는 말은 표로 바로 바꾸고, ② 남은 것만 AI에게 짧게 한 번 물어 바꾸고,
// ③ 그래도 남으면 경고로 알린다. 바꾼 것은 화면에 「자동 고침」으로 보여 준다.
const 고정번역 = {
  "冰敷": "냉찜질", "冷敷": "냉찜질", "热敷": "온찜질", "熱敷": "온찜질", "呼吸": "호흡", "疼痛": "통증",
  "护理": "간호", "護理": "간호", "患者": "환자", "观察": "관찰", "觀察": "관찰", "评估": "평가", "評估": "평가",
  "体位": "체위", "體位": "체위", "运动": "운동", "運動": "운동", "监测": "모니터링", "監測": "모니터링",
  "饮食": "식이", "飲食": "식이", "伤口": "상처", "傷口": "상처", "感染": "감염", "教育": "교육",
  "hareket": "움직임",
  // 한 글자만 섞일 때 (예: 冰팩 → 얼음팩)
  "冰": "얼음", "冷": "냉", "热": "온", "熱": "온", "温": "온", "溫": "온", "痛": "통증",
};
const 번역키 = Object.keys(고정번역).sort((x, y) => y.length - x.length);  // 긴 말부터 바꾼다
const 허용영문 = new Set([
  ...Object.keys(약어).map((k) => k.toLowerCase()),
  "mmhg", "ml", "mg", "kg", "cm", "mm", "kcal", "mcg", "iu", "nanda", "soap", "spo2",
]);
function 외래말찾기(글) {
  const 찾음 = new Set();
  for (const m of 글.matchAll(/[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\u0400-\u04FF]+/g)) 찾음.add(m[0]);
  // 소문자로 시작하는 3글자 이상 로마자 낱말 (NRS·SpO2 같은 약어와 단위는 뺀다)
  for (const m of 글.matchAll(/(?<![A-Za-z0-9])[a-zà-ÿğışçöü][a-zà-ÿğışçöü]{2,}(?![A-Za-z0-9])/g)) {
    if (!허용영문.has(m[0].toLowerCase())) 찾음.add(m[0]);
  }
  return [...찾음];
}
const 바꾸기 = (글, 원래, 새말) => 글.split(원래).join(새말);
async function 외래말고치기(env, 글) {
  const 고침 = [];
  for (const w of 번역키) {
    if (글.includes(w)) { 글 = 바꾸기(글, w, 고정번역[w]); 고침.push([w, 고정번역[w]]); }
  }
  // 남은 것은 앞뒤 한글까지 붙여 구절로 묻는다 (예: 「冰팩」). 한 글자만 물으면 뜻을 못 잡는다.
  const 구절 = new Set();
  for (const m of 글.matchAll(/[가-힣]*[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\u0400-\u04FF]+[가-힣]*/g)) 구절.add(m[0]);
  for (const w of 외래말찾기(글)) if (!/[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\u0400-\u04FF]/.test(w)) 구절.add(w);
  const 남음 = [...구절].slice(0, 8);
  if (남음.length) {
    try {
      const r = await env.AI.run(모델, {
        messages: [
          { role: "system", content: "간호 기록에 섞인 외국어 낱말을 한국 간호학과에서 쓰는 한국어 낱말로 바꾼다. 뜻만 바꾸고 설명은 붙이지 않는다." },
          { role: "user", content: "바꿀 낱말: " + 남음.join(", ") },
        ],
        max_tokens: 200, temperature: 0,
        response_format: { type: "json_schema", json_schema: {
          type: "object",
          properties: { 바꿈: { type: "array", items: { type: "object",
            properties: { 원래: { type: "string" }, 한국어: { type: "string" } }, required: ["원래", "한국어"] } } },
          required: ["바꿈"],
        } },
      });
      const 구조 = 객체로(r && r.response !== undefined ? r.response : r);
      for (const { 원래, 한국어 } of (구조 && 구조.바꿈) || []) {
        if (typeof 원래 !== "string" || typeof 한국어 !== "string") continue;
        if (!남음.includes(원래) || !/[가-힣]/.test(한국어) || 외래말찾기(한국어).length || 한국어.length > 20) continue;
        글 = 바꾸기(글, 원래, 한국어.trim());
        고침.push([원래, 한국어.trim()]);
      }
    } catch { /* 고치지 못하면 아래에서 경고로 알린다 */ }
  }
  return { 글, 고침, 남음: 외래말찾기(글) };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const 디버그 = new URL(request.url).searchParams.get("debug") === "1";

  let 입력 = "", 피드백 = "", 기록 = [], 양식 = "";
  try {
    const body = await request.json();
    입력 = (body && typeof body.입력 === "string") ? body.입력.trim() : "";
    피드백 = (body && typeof body.피드백 === "string") ? body.피드백.trim().slice(0, 1000) : "";
    기록 = 기록정리(body && body.기록);
    양식 = (body && typeof body.양식 === "string" && Object.hasOwn(양식지시, body.양식)) ? body.양식 : "";
  } catch { 입력 = ""; }

  // 모델을 부르기 전에 거르는 1차 멈춤. 한도도 아끼고, 멈춤이 눈에 보입니다.
  // 대화 중에는 "2번 바꿔" 같은 짧은 요청도 받는다.
  if (입력.length < (기록.length ? 2 : 5)) {
    return Response.json({ 상태: "물음", 내용: "무엇을 도와드릴지 한 줄만 적어 주세요." });
  }

  const 걸림 = 개인정보찾기(입력) || 개인정보찾기(피드백)
    || 기록.filter((t) => t.role === "user").map((t) => 개인정보찾기(t.content)).find(Boolean);
  if (걸림) {
    return Response.json({
      상태: "물음",
      내용: `환자를 알아볼 수 있는 정보(${걸림.종류}: 「${걸림.찾은것}」)가 들어 있어요. 지우거나 "김OO"처럼 가리고 다시 보내 주세요.`,
    });
  }

  // 메모 없는 요청 멈춤 — 이것도 규칙으로. 실습 메모에는 거의 언제나 숫자(나이대·병일·수치)가 있다.
  if (!기록.length && !/\d/.test(입력) && 입력.length < 40) {
    return Response.json({
      상태: "물음",
      내용: "정리할 실습 메모가 필요해요. 나이대·진단명·증상·수치처럼 그날 적은 메모를 그대로 붙여 넣어 주세요.",
    });
  }

  const 보낼글 = 피드백 ? `${입력}\n\n지난 피드백:\n${피드백}` : 입력;
  const 메시지 = [
    { role: "system", content: 양식 ? `${지시문}\n\n[양식 바꾸기]\n${양식지시[양식].trim()}` : 지시문 },
    ...기록,
    { role: "user", content: 보낼글 },
  ];

  let 결과 = null;
  try {
    결과 = await env.AI.run(모델, {
      messages: 메시지,
      max_tokens: 1500, temperature: 0.2,
      response_format: { type: "json_schema", json_schema: 스키마 },
    });
  } catch {
    // 스키마를 못 지키는 모델이면 한 번만 평범하게 다시 부른다.
    try {
      결과 = await env.AI.run(모델, { messages: 메시지, max_tokens: 1500, temperature: 0.2 });
    } catch {
      return Response.json(
        { 상태: "오류", 내용: "지금은 답할 수 없습니다. 하루 사용 한도를 넘었거나 모델 이름이 틀렸을 수 있습니다." },
        { status: 503 },
      );
    }
  }

  const 원시 = (결과 && 결과.response !== undefined) ? 결과.response : 결과;
  const 구조 = 객체로(원시);
  const 본문 = { 상태: "답", 내용: "" };

  if (구조 && typeof 구조.status === "string") {
    // 멈춤(물음)은 위의 규칙만 낸다. AI의 답은 언제나 「답」으로 보여 준다.
    본문.상태 = "답";
    본문.내용 = 글로(구조.text).trim();
  }
  if (!본문.내용) 본문.내용 = 글로(원시).trim() || "답을 만들지 못했습니다.";
  if (본문.상태 === "답") {
    // 모델이 가끔 칸 제목을 【…] 처럼 다른 괄호로 닫는다. 화면이 칸을 나눌 수 있게 바로잡는다.
    본문.내용 = 본문.내용
      .replace(/【([^】\]\n]{1,30})\]/g, "【$1】")
      .replace(/(^|\n)\s*\[([^\]\n]{1,30})\]/g, "$1【$2】");
    const 경고들 = [];
    const 어긋남 = 진단검사(본문.내용);
    if (어긋남.length) {
      경고들.push(`자동 검사: 「${어긋남.join("」, 「")}」은(는) 정해진 간호진단 목록에 없는 이름이에요. 교재의 NANDA 진단명과 맞는지 확인하세요.`);
    }
    // 한자·다른 나라 말이 섞였으면 한국어로 바꾼다.
    const 고친결과 = await 외래말고치기(env, 본문.내용);
    본문.내용 = 고친결과.글;
    if (고친결과.고침.length) 본문.고침 = 고친결과.고침.map(([a, b]) => `「${a}」→「${b}」`).join(", ");
    if (고친결과.남음.length) {
      경고들.push(`자동 검사: 한국어가 아닌 말 「${고친결과.남음.join("」, 「")}」을(를) 바꾸지 못했어요. 그 부분은 직접 고쳐 주세요.`);
    }
    if (경고들.length) 본문.경고 = 경고들.join("\n");
  }
  if (디버그) 본문._원문 = (typeof 원시 === "string" ? 원시 : JSON.stringify(원시)).slice(0, 600);
  return Response.json(본문);
}
