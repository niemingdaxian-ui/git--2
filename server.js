const http = require("http");
const fs = require("fs");
const path = require("path");

loadEnv(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const ARK_API_KEY = process.env.ARK_API_KEY || "";
const ARK_BASE_URL = (process.env.ARK_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3").replace(/\/$/, "");
const ARK_MODEL_ID = process.env.ARK_MODEL_ID || "doubao-seed-2-0-lite-260215";
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/rewrite") {
      await handleRewrite(req, res);
      return;
    }

    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }

    sendJson(res, 405, { error: "Method Not Allowed" });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: "Server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});

async function handleRewrite(req, res) {
  if (!ARK_API_KEY) {
    sendJson(res, 500, { error: "Missing ARK_API_KEY in .env" });
    return;
  }

  const body = await readJsonBody(req);
  const sourceText = typeof body.text === "string" ? body.text.trim() : "";

  if (!sourceText) {
    sendJson(res, 400, { error: "请输入要改写的原始文字。" });
    return;
  }

  const prompt = [
    "请把下面这段文字改写成小红书爆款文案。",
    "要求：",
    "1. 保留原意，但明显更吸引人。",
    "2. 语言自然、有感染力，适合小红书风格。",
    "3. 带适量 emoji，不要堆砌。",
    "4. 可以适当分段，提升可读性。",
    "5. 不要编造原文没有的核心事实。",
    "",
    "原始文字：",
    sourceText,
  ].join("\n");

  const upstream = await fetch(`${ARK_BASE_URL}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ARK_API_KEY}`,
    },
    body: JSON.stringify({
      model: ARK_MODEL_ID,
      temperature: 0.8,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: [
                "你是一个擅长写小红书爆款文案的中文写手，输出要抓人、有节奏感、带少量表情，并且忠于原文信息。",
                "",
                prompt,
              ].join("\n"),
            },
          ],
        },
      ],
      stream: false,
    }),
  });

  const data = await upstream.json().catch(() => ({}));

  if (!upstream.ok) {
    let message =
      data?.error?.message ||
      data?.message ||
      "调用字节接口失败，请检查 API Key、Base URL 或模型 ID。";

    if (data?.error?.code === "InvalidEndpointOrModel.NotFound") {
      message =
        "当前 `ARK_MODEL_ID` 无效。请使用你账号实际可调用的模型 ID，例如你 curl 里那种 `doubao-seed-2-0-lite-260215`。";
    }

    sendJson(res, upstream.status, { error: message, raw: data });
    return;
  }

  const result = extractResponseText(data);

  if (!result) {
    sendJson(res, 502, { error: "接口已返回，但没有拿到改写结果。", raw: data });
    return;
  }

  sendJson(res, 200, { result });
}

async function serveStatic(req, res) {
  const url = req.url === "/" ? "/index.html" : req.url;
  const safePath = path.normalize(url).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    sendJson(res, 404, { error: "Not Found" });
    return;
  }

  if (stat.isDirectory()) {
    sendJson(res, 404, { error: "Not Found" });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const content = await fs.promises.readFile(filePath);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
  });
  res.end(content);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function extractResponseText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const outputs = Array.isArray(data?.output) ? data.output : [];
  const chunks = [];

  for (const item of outputs) {
    if (!item || item.type !== "message" || !Array.isArray(item.content)) {
      continue;
    }

    for (const part of item.content) {
      if (!part) {
        continue;
      }

      if (typeof part.text === "string" && part.text.trim()) {
        chunks.push(part.text.trim());
        continue;
      }

      if (typeof part.content === "string" && part.content.trim()) {
        chunks.push(part.content.trim());
      }
    }
  }

  return chunks.join("\n\n").trim();
}
