// Intercepted test destinations only. These are not programme specifications.
export const testPartners = {
  booking:{
    webId:'booking-web-test',iosId:'booking-ios-test',androidId:'booking-android-test',samePriceConfirmed:true,
    hotelTemplate:'https://www.booking.com/searchresults.html?ss={place}&checkin={checkin}&checkout={checkout}&group_adults={guests}&no_rooms={rooms}&group_children=0&aid={id}&label={screen}',
  },
  trip:{
    webId:'trip-web-test',iosId:'trip-ios-test',androidId:'trip-android-test',samePriceConfirmed:false,
    hotelTemplate:'https://www.trip.com/hotels/list?city={cityId}&searchWord={place}&checkin={checkin}&checkout={checkout}&adult={guests}&crn={rooms}&ref={id}&source={screen}',
    trainTemplate:'https://www.trip.com/trains/test?from={from}&to={to}&date={date}&ref={id}&source={screen}',
    transferTemplate:'https://www.trip.com/transfer/test?city={place}&airport={airport}&date={date}&ref={id}&source={screen}',
    ticketTemplates:Object.fromEntries(['panda-base','palace','sh-museum','shaanxi-museum','west-lake'].map(id=>
      [id,'https://www.trip.com/tickets/'+id+'?sight={place}&date={date}&ref={id}&source={screen}'])),
  },
};

// Swap only the empty public configuration in an intercepted Metro JS response.
// The exported files, application, local storage and URLs have no override switch.
export function testPartnerScript(source){
  if(!source.includes('ticketTemplates'))return source;
  return source.replace(/(["']?partners["']?\s*:\s*)\{\s*["']?booking["']?\s*:\s*\{[^{}]*\}\s*,\s*["']?trip["']?\s*:\s*\{[^{}]*ticketTemplates["']?\s*:\s*\{\s*\}\s*\}\s*\}/g,
    (_,key)=>key+JSON.stringify(testPartners));
}
