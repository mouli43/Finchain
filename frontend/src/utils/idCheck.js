import Tesseract from "tesseract.js";

const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];

export function verhoeffValid(num) {
  if (!/^[2-9]\d{11}$/.test(num)) return false;
  let c = 0;
  num.split("").reverse().forEach((ch, i) => { c = d[c][p[i % 8][Number(ch)]]; });
  return c === 0;
}

// Returns { ok, problems[] }
export async function checkIdDocument(file, expectedName = "") {
  const problems = [];

  if (!file.type.startsWith("image/")) {
    return { ok: false, problems: ["OCR works on images only. Upload a JPG or PNG, or send the PDF for manual review."] };
  }

  const { data } = await Tesseract.recognize(file, "eng");
  const text = data.text || "";

  // 1. Find a 12-digit number (spaces allowed between groups of 4)
  const found = text.match(/\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b/);
  if (!found) {
    problems.push("No 12-digit ID number found in the document.");
  } else if (!verhoeffValid(found[0].replace(/\s/g, ""))) {
    problems.push("The ID number fails the checksum, so it is not a valid Aadhaar number.");
  }

  // 2. Keyword check (soft signal)
  if (!/aadhaar|government of india|uidai/i.test(text)) {
    problems.push("The document does not look like an Aadhaar card.");
  }

  // 3. Name match
  if (expectedName) {
    const words = expectedName.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = words.filter((w) => text.toLowerCase().includes(w)).length;
    if (hit < Math.ceil(words.length / 2)) {
      problems.push("The name on the document does not match your account name.");
    }
  }

  return { ok: problems.length === 0, problems };
}