// Only copy on a reader's explicit request. No form submission or persistence.
const statusLine = document.getElementById('status')
let timer
function notice(message) {
  clearTimeout(timer)
  statusLine.textContent = message
  timer = setTimeout(() => { statusLine.textContent = '' }, 3200)
}
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy],[data-link]')
  if (!button) return
  const field = document.getElementById(button.dataset.copy)
  const idea = button.hasAttribute('data-idea') && document.getElementById('idea')
  const prefix = idea && idea.value.trim() ? '我的构思\n' + idea.value.trim() + '\n\n' : ''
  const url = location.origin + location.pathname
  const content = field ? prefix + field.value : url
  try {
    await navigator.clipboard.writeText(content)
    notice(field ? (prefix ? '已复制构思和提示词' : '已复制，可直接粘贴') : '已复制本页链接')
  } catch {
    if (!field || prefix) {
      window.prompt('请长按复制', content)
      return
    }
    field.closest('details')?.setAttribute('open','')
    field.focus()
    field.select()
    field.setSelectionRange(0, field.value.length)
    notice('浏览器限制自动复制，请长按所选文字复制')
  }
})
