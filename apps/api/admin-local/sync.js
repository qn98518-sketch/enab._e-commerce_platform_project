let previewPending = Promise.resolve();
let unsaved = 0;
let previewFailed = false;
let previewPrevious = JSON.stringify(workspace.data);
function persist() {
  const snapshot = JSON.stringify(state);
  if (previewFailed || snapshot === previewPrevious) return;
  previewPrevious = snapshot;
  unsaved++;
  previewPending = previewPending
    .then(async () => {
      if (previewFailed) return;
      const result = await fetch("/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revision: workspace.revision,
          data: JSON.parse(snapshot),
        }),
      });
      if (!result.ok) throw Error(String(result.status));
      workspace.revision = (await result.json()).revision;
      unsaved--;
    })
    .catch((error) => {
      previewFailed = true;
      alert(
        "Không thể lưu (" +
          error.message +
          "). Hãy tải lại trang trước khi tiếp tục.",
      );
    });
}
window.addEventListener("beforeunload", (event) => {
  if (unsaved) {
    event.preventDefault();
    event.returnValue = true;
  }
});
