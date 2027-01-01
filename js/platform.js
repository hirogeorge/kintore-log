// 機種の判定。iPhone だけ動きを変えるところで使う
/** iPhone・iPad か。iPad は Mac を名乗るので、タッチ画面があるかどうかで見分ける */
export const detectIOS = ({ userAgent = '', maxTouchPoints = 0 }) =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

export const isIOS = detectIOS(navigator);
/** iPhone で、ホーム画面のアイコンからではなく、ブラウザの中で開いているか */
export const inIOSBrowser = isIOS && !navigator.standalone;
