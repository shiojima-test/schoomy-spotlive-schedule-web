/**
 * 毎月自動更新.gs v1.0 (2026-12-14)
 * ※シートのApps Script「スケジュールPDF自動作成」に「毎月自動更新.gs」として入れたものの控え。
 *   トリガー: 時間主導型・月ベース・毎月1日 午前0〜1時(JST)・エラーはすぐ通知(contact.schoomy@gmail.com)
 *
 * 毎月1日の朝(時間主導トリガー)に動き、スポットライブ放送スケジュールを自動で更新する。
 *   1. configの月を今月(日本時間)に進める
 *   2. 版を+1して GitHub Actions でPDFを作る
 *   3. HPのダウンロードボタンが指す「最新版PDF」を差し替える
 * 失敗したときは例外を投げる(トリガーの失敗通知メールが届く)。
 * スポットライブは2027年3月で終わるため、2027-04以降は何もしない。
 * 画面の操作(ui.alert)は使わない。ボタンからの手動更新(コード.gs)はそのまま使える。
 * readConfig_ / bumpVersion_ / dispatchWorkflow_ / pollWorkflow_ / downloadAndSaveToDrive_ / setConfig_ は
 * 同じプロジェクトのコード.gs(update-version.gs v2.2)のものを使う。
 */
const AUTO_LAST_MONTH = '2027-03';

function monthlyAutoBuild() {
  const month = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM');
  if (month > AUTO_LAST_MONTH) {
    Logger.log('自動更新の対象外の月です: ' + month);
    return;
  }

  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('GITHUB_TOKEN が未設定です');

  const cfg = readConfig_();
  if (!cfg) throw new Error('configシートを読めませんでした');

  const newVersion = bumpVersion_(cfg.version);

  const runId = dispatchWorkflow_(token, month, newVersion);
  if (!runId) throw new Error('GitHub Actions を起動できませんでした (' + month + ' ' + newVersion + ')');

  const conclusion = pollWorkflow_(token, runId);
  if (conclusion !== 'success') {
    throw new Error('ビルドが ' + conclusion + ' で終了しました (' + month + ' ' + newVersion + ' run ' + runId + ')');
  }

  const result = downloadAndSaveToDrive_(token, month, newVersion, cfg.driveFolderId, cfg.latestFileId);
  if (!result) throw new Error('Driveへの保存に失敗しました (' + month + ' ' + newVersion + ')');

  // 成功したときだけ config を進める(失敗で版番号を空けない)
  setConfig_('month', month);
  setConfig_('version', newVersion);
  setConfig_('lastUpdate', new Date());
  if (result.latestFileId && result.latestFileId !== cfg.latestFileId) {
    setConfig_('latestFileId', result.latestFileId);
  }
  Logger.log('自動更新しました: ' + month + ' ' + newVersion);
}
