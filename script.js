const form = document.getElementById("redeem-form");
const input = document.getElementById("redeem-code");
const feedback = document.getElementById("code-feedback");

function normalizeCode(rawCode) {
  return rawCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 16)
    .replace(/(.{4})/g, "$1-")
    .replace(/-$/, "");
}

function isValidCode(code) {
  return /^[A-Z0-9]{4}(?:-[A-Z0-9]{4}){2,3}$/.test(code);
}

input.addEventListener("input", () => {
  const caret = input.selectionStart;
  input.value = normalizeCode(input.value);
  if (caret !== null) {
    input.setSelectionRange(input.value.length, input.value.length);
  }
  feedback.textContent = "";
  feedback.className = "feedback";
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = input.value.trim();

  if (!isValidCode(code)) {
    feedback.textContent = "Kod geçersiz. Lütfen doğru formatta girin.";
    feedback.className = "feedback error";
    input.focus();
    return;
  }

  feedback.textContent = `Kod doğrulandı: ${code}. Ödül hesabına tanımlandı.`;
  feedback.className = "feedback success";
});
