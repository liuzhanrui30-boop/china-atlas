export const languages:Record<string,string>={"en":"English","es":"Español","fr":"Français","de":"Deutsch","ja":"日本語","ko":"한국어","it":"Italiano","pt":"Português","ru":"Русский","th":"ไทย","ar":"العربية","vi":"Tiếng Việt","id":"Bahasa Indonesia","nl":"Nederlands","tr":"Türkçe","hi":"हिन्दी"};
const rows:Record<string,string[]>={
  "zh": [
    "请问入口在哪里？",
    "可以用护照预约吗？",
    "请问在哪个站台？",
    "可以刷卡吗？",
    "请带我去这个地址。",
    "请问洗手间在哪里？"
  ],
  "en": [
    "Where is the entrance?",
    "Can I book with a passport?",
    "Which platform?",
    "Can I pay by card?",
    "Please take me to this address.",
    "Where is the restroom?"
  ],
  "es": [
    "¿Dónde está la entrada?",
    "¿Puedo reservar con pasaporte?",
    "¿Qué andén?",
    "¿Puedo pagar con tarjeta?",
    "Lléveme a esta dirección, por favor.",
    "¿Dónde está el baño?"
  ],
  "fr": [
    "Où est l’entrée ?",
    "Puis-je réserver avec un passeport ?",
    "Quel quai ?",
    "Puis-je payer par carte ?",
    "Emmenez-moi à cette adresse, s’il vous plaît.",
    "Où sont les toilettes ?"
  ],
  "de": [
    "Wo ist der Eingang?",
    "Kann ich mit einem Reisepass buchen?",
    "Welcher Bahnsteig?",
    "Kann ich mit Karte zahlen?",
    "Bitte fahren Sie mich zu dieser Adresse.",
    "Wo ist die Toilette?"
  ],
  "ja": [
    "入口はどこですか？",
    "パスポートで予約できますか？",
    "何番ホームですか？",
    "カードで払えますか？",
    "この住所までお願いします。",
    "トイレはどこですか？"
  ],
  "ko": [
    "입구가 어디예요?",
    "여권으로 예약할 수 있나요?",
    "몇 번 승강장인가요?",
    "카드로 결제할 수 있나요?",
    "이 주소로 가 주세요.",
    "화장실이 어디예요?"
  ],
  "it": [
    "Dov’è l’ingresso?",
    "Posso prenotare con il passaporto?",
    "Quale binario?",
    "Posso pagare con la carta?",
    "Mi porti a questo indirizzo, per favore.",
    "Dov’è il bagno?"
  ],
  "pt": [
    "Onde fica a entrada?",
    "Posso reservar com o passaporte?",
    "Qual é a plataforma?",
    "Posso pagar com cartão?",
    "Leve-me a este endereço, por favor.",
    "Onde fica o banheiro?"
  ],
  "ru": [
    "Где вход?",
    "Можно забронировать по паспорту?",
    "Какая платформа?",
    "Можно оплатить картой?",
    "Отвезите меня по этому адресу, пожалуйста.",
    "Где туалет?"
  ],
  "th": [
    "ทางเข้าอยู่ที่ไหน",
    "ใช้หนังสือเดินทางจองได้ไหม",
    "ชานชาลาไหน",
    "จ่ายด้วยบัตรได้ไหม",
    "ช่วยพาไปตามที่อยู่นี้ด้วย",
    "ห้องน้ำอยู่ที่ไหน"
  ],
  "ar": [
    "أين المدخل؟",
    "هل يمكنني الحجز بجواز السفر؟",
    "أي رصيف؟",
    "هل يمكنني الدفع بالبطاقة؟",
    "خذني إلى هذا العنوان من فضلك.",
    "أين دورة المياه؟"
  ],
  "vi": [
    "Lối vào ở đâu?",
    "Tôi có thể đặt bằng hộ chiếu không?",
    "Sân ga nào?",
    "Tôi có thể thanh toán bằng thẻ không?",
    "Làm ơn đưa tôi đến địa chỉ này.",
    "Nhà vệ sinh ở đâu?"
  ],
  "id": [
    "Di mana pintu masuknya?",
    "Bisakah saya memesan dengan paspor?",
    "Peron berapa?",
    "Bisakah saya membayar dengan kartu?",
    "Tolong antar saya ke alamat ini.",
    "Di mana toilet?"
  ],
  "nl": [
    "Waar is de ingang?",
    "Kan ik met een paspoort boeken?",
    "Welk perron?",
    "Kan ik met de kaart betalen?",
    "Breng me alstublieft naar dit adres.",
    "Waar is het toilet?"
  ],
  "tr": [
    "Giriş nerede?",
    "Pasaportla rezervasyon yapabilir miyim?",
    "Hangi peron?",
    "Kartla ödeyebilir miyim?",
    "Lütfen beni bu adrese götürün.",
    "Tuvalet nerede?"
  ],
  "hi": [
    "प्रवेश द्वार कहाँ है?",
    "क्या पासपोर्ट से बुकिंग हो सकती है?",
    "कौन सा प्लेटफ़ॉर्म है?",
    "क्या मैं कार्ड से भुगतान कर सकता हूँ?",
    "कृपया मुझे इस पते पर ले चलिए।",
    "शौचालय कहाँ है?"
  ]
};
export function quickPairs(lang:string,reverse:boolean){
 return rows[lang]!.map((text,i)=>reverse?[rows.zh![i]!,text] as const:[text,rows.zh![i]!] as const);
}
const clean=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/[？?¿。.!؟।\s’']/g,'');
export function quickTranslate(lang:string,reverse:boolean,input:string){
 const q=clean(input);
 return quickPairs(lang,reverse).find(([from])=>clean(from)===q)?.[1];
}
