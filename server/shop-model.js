import { mediaUrl } from './forum-model.js';
import { ServiceError } from './http-client.js';

// Values and field names from AltAmino's StoreItemType, RestrictType and StoreService.
export const sections = Object.freeze({
  frames: { group: 'avatar-frame', type: 122, key: 'frameId', path: 'avatar-frame', field: 'avatarFrame' },
  bubbles: { group: 'chat-bubble', type: 116, key: 'bubbleId', path: 'chat/chat-bubble', field: 'chatBubble' },
});
const standard = '85045ed8-b05b-40de-907e-ec886889d086';
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
const priceNumber = n => Number.isSafeInteger(n) && n >= 0;
const short = (v, n = 110) => typeof v === 'string' ?
  v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim().slice(0, n) : '';
const date = d => typeof d === 'string' && Number.isFinite(Date.parse(d)) ? new Date(d).toISOString() : null;
const decimal = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? Math.round(n * 100) / 100 : null;
export const selectedBubble = id => id === standard || id === null ? null : safeId(id) ? id : undefined;
function bubbleStyle(config) {
  const numbers = (v, length) => Array.isArray(v) && v.length === length && v.every(n => Number.isFinite(n) && n >= 0 && n < 8192);
  if (!numbers(config?.zoomPoint, 2)) return;
  return {
    zoomPoint: config.zoomPoint, contentInsets: numbers(config.contentInsets, 4) ? config.contentInsets : undefined,
    color: Number.isInteger(config.color) || /^#[a-f0-9]{6,8}$/i.test(config.color) ? config.color : undefined,
  };
}

export function walletBalance(data) {
  const total = decimal(data?.wallet?.totalCoinsFloat ?? data?.wallet?.totalCoins);
  if (total == null) throw new ServiceError('Não foi possível conferir seu saldo no AltAmino.');
  return total;
}
export function movement(raw) {
  const amount = decimal(raw?.originCoinsFloat ?? raw?.changedCoins);
  if (amount == null) return null;
  return { amount, date: date(raw.createdTime), title: short(raw.extData?.description) || 'Transação',
    note: short(raw.extData?.subtitle, 140) };
}
function offer(r) {
  const duration = r?.availableDuration ?? 0;
  if (!priceNumber(duration) || ![1, 2, 3, 4].includes(r?.restrictType)) return { price: null };
  const price = r.restrictType === 4 ? r.restrictValue : 0;
  if (!priceNumber(price)) return { price: null };
  // discountValue is the final price charged to Plus members, not a percentage.
  const plusPrice = r.discountStatus === 1 && priceNumber(r.discountValue) && r.discountValue < price
    ? r.discountValue : undefined;
  return { price, plusPrice, membership: r.restrictType === 2, duration };
}
export function storeEntry(raw, section, ndcId, start = 0, collection = false) {
  const item = collection ? raw : raw?.refObject;
  const id = item?.[section.key];
  if (!safeId(id) || id === standard || !short(item.name) || item.needHidden || item.isBlocked) return null;
  if (!collection && (raw.refObjectType !== section.type || raw.refObjectId !== id ||
      raw.hidden || raw.status || raw.needHidden || item.status || item.hidden)) return null;
  if (item.ndcId != null && item.ndcId !== ndcId) return null;
  if (Array.isArray(item.availableNdcIds) && item.availableNdcIds.length && !item.availableNdcIds.includes(ndcId)) return null;
  const own = item.ownershipInfo;
  const expiry = date(own?.expiredTime);
  const expired = own?.expiredTime != null && (!expiry || Date.parse(expiry) <= Date.now());
  const owned = own?.ownershipStatus === 1 && !expired;
  // An expired item or a malformed ownership record must not be offered again.
  if (collection && !owned) return null;
  const image = section === sections.frames ? mediaUrl(item.icon) :
    mediaUrl(item.coverImage) || mediaUrl(item.bannerImage) || mediaUrl(item.backgroundImage);
  const archive = mediaUrl(item.resourceUrl);
  const resourceUrl = archive && /^https:\/\/media\.altamino\.top\/(?:store-resources|user-uploads\/images\/store-admin)\/[\w./-]+\.zip$/i.test(archive) ? archive : undefined;
  const kind = section === sections.frames ? 'frames' : 'bubbles';
  const preview = resourceUrl && !collection ? '/api/shop/' + ndcId + '/' + kind + '/art/' + id + '?start=' + start : undefined;
  return { id, start, name: short(item.name), image, resourceUrl, preview,
    config: section === sections.bubbles ? bubbleStyle(item.config) : undefined,
    owned, active: owned && item.isActivated === true, expires: expiry,
    ...(own && !owned ? { price: null } : offer(item.restrictionInfo || raw.itemRestrictionInfo)) };
}
export function page(data, list, start, amount) {
  const next = start + list.length;
  const more = list.length > 0 && next <= 10000 &&
    (Number.isSafeInteger(data.allItemCount) ? next < data.allItemCount : list.length >= amount);
  return { next, more };
}
