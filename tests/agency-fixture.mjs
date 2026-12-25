export const agency={legalName:'Imaginary Teapot Travel TEST ONLY',licence:'FAKE-TEST-000'};
export const settings={ATLAS_AGENCY_ENABLED:'1',ATLAS_AGENCY_LEGAL_NAME:agency.legalName,ATLAS_AGENCY_LICENCE:agency.licence};
export const fields={dates:'Early April',group:'2 adults',priorities:'Quiet gardens',budget:'Flexible, CNY',email:'visitor@example.invalid'};
export const planningRanges=[
  {dates:'20270310-20270320',budget:'15000000-20000000 IDR'},
  {dates:'2028-02-29 - 2028-03-10',budget:'IDR 14000000 - 20000000'},
  {dates:'2027-3-1 - 2027-3-8',budget:'15 000 000 - 20 000 000 IDR'},
  {dates:'２０２７０３１０－２０２７０３２０',budget:'15,000,000–20,000,000 IDR'},
];
export const privateDetails=['+86 138 0000 0000','13800138000','+1 (202) 555-0123','202-5550123',
  '4111111111111111','4111 1111 1111 1111','4111-1111-1111-1111 USD','E12345678','Passport: AB1234567',
  'visitor@example.invalid','visitor＠example.invalid','20270310-20270320 E12345678','15000000-20000000 IDR +86 138 0000 0000'];
export const submission=(extra={})=>({action:'create',category:'agency',consent:true,
  requestId:crypto.randomUUID().replaceAll('-',''),request:{agency,...fields,...extra}});
