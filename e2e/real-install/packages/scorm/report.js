/* global window, document */
// Reports to SCORM 1.2's API, which the player puts in a window above this page.
let above = window;
while (!above.API && above.parent !== above) {
  above = above.parent;
}
const api = above.API;
const began = Date.now();
const showSecondPage = () => {
  document.getElementById('place').textContent = 'Page 2 of 2';
};

api.LMSInitialize('');
if (api.LMSGetValue('cmi.core.lesson_location') === '2') {
  showSecondPage();
}
if (api.LMSGetValue('cmi.core.lesson_status') === 'not attempted') {
  api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
}

document.getElementById('on').onclick = () => {
  showSecondPage();
  api.LMSSetValue('cmi.core.lesson_location', '2');
  api.LMSCommit('');
};
document.getElementById('end').onclick = () => {
  api.LMSSetValue('cmi.core.score.min', '0');
  api.LMSSetValue('cmi.core.score.max', '100');
  api.LMSSetValue('cmi.core.score.raw', '90');
  api.LMSSetValue('cmi.core.lesson_status', 'passed');
  api.LMSCommit('');
};
window.addEventListener('pagehide', () => {
  const seconds = Math.min(59, Math.round((Date.now() - began) / 1000));
  api.LMSSetValue('cmi.core.session_time', `0000:00:${String(seconds).padStart(2, '0')}`);
  api.LMSFinish('');
});
