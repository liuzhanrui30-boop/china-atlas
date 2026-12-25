export const agency={legalName:'Imaginary Teapot Travel TEST ONLY',licence:'FAKE-TEST-000'};
export const settings={ATLAS_AGENCY_ENABLED:'1',ATLAS_AGENCY_LEGAL_NAME:agency.legalName,ATLAS_AGENCY_LICENCE:agency.licence};
export const fields={dates:'Early April',group:'2 adults',priorities:'Quiet gardens',budget:'Flexible, CNY',email:'visitor@example.invalid'};
export const submission=(extra={})=>({action:'create',category:'agency',consent:true,
  requestId:crypto.randomUUID().replaceAll('-',''),request:{agency,...fields,...extra}});
