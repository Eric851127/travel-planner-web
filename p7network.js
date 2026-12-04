/* Traveler reads its existing read-only API as JSON, without Google account cookies. */
(function () {
  'use strict';
  const REQUEST_TIMEOUT_MS = 18000;
  const connectionError = (code, message) => Object.assign(new Error(message), {code});

  async function fetchOnce(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal
      });
      if (!response.ok) {
        if ([401,403].includes(response.status)) throw connectionError('TRAVELER_ACCESS','Google 拒絕讀取旅程資料');
        if (response.status < 500 && response.status !== 429) throw connectionError('TRAVELER_RESPONSE','資料服務回應異常');
        throw connectionError('TRAVELER_NETWORK','暫時無法連上資料服務');
      }
      if (!(response.headers.get('Content-Type') || '').toLowerCase().includes('application/json')) {
        throw connectionError('TRAVELER_RESPONSE','Google 沒有回傳行程資料');
      }
      const payload = await response.json();
      if (!payload || typeof payload.success !== 'boolean') {
        throw connectionError('TRAVELER_RESPONSE','資料服務回應異常');
      }
      return payload;
    } catch (error) {
      if (String(error?.code || '').startsWith('TRAVELER_')) throw error;
      throw connectionError('TRAVELER_NETWORK','暫時無法連上資料服務');
    } finally {
      clearTimeout(timer);
    }
  }

  async function readTravelerJson(value, timeoutMs = REQUEST_TIMEOUT_MS) {
    if (navigator.onLine === false) throw connectionError('TRAVELER_OFFLINE','目前沒有網路連線');
    const url = new URL(value);
    url.searchParams.delete('callback');
    const firstBudget = Math.max(1, Math.floor(timeoutMs / 2));
    try {
      return await fetchOnce(url,firstBudget);
    } catch (error) {
      if (error.code !== 'TRAVELER_NETWORK' || navigator.onLine === false) throw error;
      return fetchOnce(url,Math.max(1,timeoutMs-firstBudget));
    }
  }

  window.TRAVEL_PLANNER_NETWORK = Object.freeze({
    version: '2026-12-04', timeoutMs: REQUEST_TIMEOUT_MS, transport: 'anonymous-json',
    read: readTravelerJson
  });
})();
