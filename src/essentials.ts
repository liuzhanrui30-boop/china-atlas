import { sources } from './catalog';

export type GuideTopic = keyof typeof guides;
export const guides = {Payments:{title:['Pay at a shop','在店内付款'],steps:[
      ['Before departure, install Alipay or WeChat, add your phone number and link an eligible international bank card. Complete any identity check inside the official app.','出发前安装支付宝或微信，填写手机号，绑定支持的国际银行卡，并在官方应用内按提示完成身份验证。'],
      ['Ask whether to scan the merchant’s code or show your payment code. Verify the merchant name, amount in RMB and any fees before confirming.','先问商户是扫店内二维码还是出示付款码。确认商户名称、人民币金额及费用后再付款。'],
      ['If the transaction fails, check the bank notification and payment status before retrying. Ask to use cash or a physical card and keep the receipt.','付款失败时先查银行通知和交易状态，再决定是否重试。可询问能否用现金或实体卡，并保留收据。']
    ], url: sources.payment},
  Connectivity:{title:['Get online on arrival','抵达后联网'],steps:[
      ['Compare roaming with a local SIM or a compatible travel eSIM. Check phone compatibility, mainland coverage, data limits and whether the plan includes a phone number.','比较漫游、本地 SIM 卡和旅行 eSIM。确认设备兼容性、中国内地覆盖、流量和是否附带号码。'],
      ['Keep access to the number that receives your bank and railway verification codes. Save booking details and hotel addresses before your flight.','保留可接收银行及铁路验证码的号码。登机前离线保存订单和酒店中文地址。'],
      ['For a local SIM, bring your passport to a carrier service counter. Test mobile data before leaving. Use the offline phrasebook while connecting.','办理本地 SIM 卡时带护照到运营商服务柜台。离开前测试移动数据，联网前可使用离线短句。']
    ], url: sources.sim},
  Transport:{title:['Ride, tap in and board','打车、乘地铁与高铁'],steps:[
      ['For a ride, use DiDi or its entry inside Alipay. Paste the Chinese address, select the pickup gate, and match the licence plate before boarding.','在滴滴或支付宝内打开打车服务，粘贴中文地址，选择上车口，上车前核对车牌。'],
      ['For metro, choose the correct city in the transport section of your payment app. If the code does not work, use a station ticket machine or staffed counter.','乘地铁时在乘车服务中选择当前城市；乘车码不可用时，改去售票机或人工窗口。'],
      ['For high-speed rail, use 12306 in English. Match names to passports, verify both stations, and allow time for security. Take the original passport to the staffed gate if needed.','高铁可使用 12306 英文服务。姓名与护照保持一致，核对两端车站，预留安检时间，必要时持护照原件走人工通道。']
    ], url: sources.railHelp},
  Arrival:{title:['Prepare for border control and check-in','准备入境和酒店入住'],steps:[
      ['Check the immigration authority’s current rules for your passport, route and purpose. Transit and ordinary tourism have different conditions.','按照护照国籍、旅行路线和目的核实当前政策，过境和普通旅游的条件不同。'],
      ['Keep onward travel details, lodging information and your passport accessible. Use the official arrival-card instructions for your entry point.','备好后续行程、住宿信息和护照，按入境口岸的官方指引填写入境卡。'],
      ['Confirm the hotel booking dates, late check-in and cancellation terms. Save its Chinese address in My trip → Today so you can show the driver after landing.','核对酒店预订日期、晚到入住和取消条款。在「我的行程 → 今天」保存酒店中文地址，落地后可直接出示给司机。']
    ], url: sources.entry}} as const;
