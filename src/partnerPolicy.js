// Shared by the app and the static privacy pages (built with plain Node).
const {partners} = require('./publicConfig.json');

function bookingPolicy(zh, platform, settings = partners) {
  const ids = platform ? [platform+'Id'] : ['webId','iosId','androidId'];
  const enabled = Object.values(settings || {}).some(p => ids.some(key => typeof p?.[key] === 'string' && /^[\w.-]{1,128}$/.test(p[key])) &&
    (p.hotelTemplate || p.trainTemplate || p.transferTemplate || Object.values(p.ticketTemplates || {}).some(Boolean)));
  // The public policy also covers past offers. In-app notices follow the current platform.
  if (platform && !enabled) return;
  return {
    terms: zh ?
      '酒店、门票、火车票和接机服务由外部平台提供，预订和退改以平台条款为准。通过标注佣金的链接预订，China Atlas 可能会获得佣金。佣金不影响排序或行程建议。' :
      'The provider’s terms apply to hotel, ticket, train and airport transfer bookings and refunds. China Atlas may earn a commission on bookings through marked links. This does not affect the order of results or trip suggestions.',
    privacy: zh ?
      '点按标注佣金的链接后，浏览器才会打开预订平台。链接只包含页面显示的地点、日期、人数或房间数等搜索条件，以及 China Atlas 的合作编号和页面类型，不含你的账号或用户编号。China Atlas 可能会获得佣金。预订平台按其隐私政策处理数据。' :
      'Only when you tap a marked booking link does your browser open the provider’s site. The link can include the place, dates, guests and rooms shown, a China Atlas partner code and the screen type. It contains no account or user ID. China Atlas may earn a commission. The provider’s privacy policy applies.',
  };
}

module.exports = {bookingPolicy};
