const sourceText = document.querySelector("#sourceText");
const rewriteButton = document.querySelector("#rewriteButton");
const copyButton = document.querySelector("#copyButton");
const statusText = document.querySelector("#statusText");
const statusLabel = document.querySelector("#statusLabel");
const statusDot = document.querySelector("#statusDot");
const resultText = document.querySelector("#resultText");

rewriteButton.addEventListener("click", handleRewrite);
copyButton.addEventListener("click", handleCopy);
sourceText.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    handleRewrite();
  }
});

async function handleRewrite() {
  if (rewriteButton.disabled) {
    return;
  }

  const text = sourceText.value.trim();

  if (!text) {
    setStatus("请先输入原始文字", "error");
    resultText.textContent = "改写结果会显示在这里。";
    resultText.classList.add("empty");
    resultText.classList.remove("loading");
    sourceText.focus();
    return;
  }

  rewriteButton.disabled = true;
  copyButton.disabled = true;
  setStatus("正在调用 AI 改写...", "loading");
  resultText.textContent = "请稍等，正在生成更吸引人的版本。";
  resultText.classList.remove("empty");
  resultText.classList.add("loading");

  try {
    const response = await fetch("/api/rewrite", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "改写失败");
    }

    resultText.textContent = data.result;
    copyButton.disabled = false;
    setStatus("改写完成，可以复制了", "success");
  } catch (error) {
    resultText.textContent = error.message;
    setStatus("调用失败", "error");
  } finally {
    rewriteButton.disabled = false;
    resultText.classList.remove("loading");
  }
}

async function handleCopy() {
  const text = resultText.textContent.trim();
  if (!text || resultText.classList.contains("empty")) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    const previous = copyButton.textContent;
    copyButton.textContent = "已复制";
    setStatus("结果已复制到剪贴板", "success");
    setTimeout(() => {
      copyButton.textContent = previous;
    }, 1500);
  } catch {
    setStatus("复制失败，请手动复制", "error");
  }
}

function setStatus(message, state) {
  statusLabel.textContent = message;
  statusDot.className = "status-dot";
  if (state) {
    statusDot.classList.add(state);
  }
}
