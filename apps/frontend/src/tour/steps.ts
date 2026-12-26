export type TourPage = 'home' | 'billing' | 'bills' | 'udhaar' | 'items' | 'purchases' | 'suppliers' | 'reports' | 'settings';

/** what the tour does on the page before it points: click something, type into a box, or put the cursor there */
export type Action = string | { type: string; text: string } | { focus: string };

export interface Step {
  /** the button or box to point at. Not on this shop's screen: the step is left out. */
  sel: string;
  open?: Action[];
  /** title and text; {key} = the words on that button, from the app's own texts */
  en: [string, string];
  hi: [string, string];
}

const pickItem: Action[] = [{ focus: '.scan-input' }, '.hits .hit'];
const field = (n: number) => `.modal .form > :nth-child(${n})`;

/** One chapter per screen, in the order a shop needs them. English = Hinglish, as the shop speaks. */
export const TOUR: { page: TourPage; steps: Step[] }[] = [
  {
    page: 'home',
    steps: [
      { sel: '.nav', en: ['Menu', 'Har kaam yahan se khulta hai. Jis naam par dabayenge, woh screen khul jayegi.'], hi: ['मेन्यू', 'हर काम यहाँ से खुलता है। जिस नाम पर दबाएँगे, वह स्क्रीन खुल जाएगी।'] },
      { sel: '.new-bill', en: ['{nav.billing}', 'Grahak saman lene aaye to yeh bada button dabayein.'], hi: ['{nav.billing}', 'ग्राहक सामान लेने आए तो यह बड़ा बटन दबाएँ।'] },
      { sel: '.tasks .task:nth-child(2)', en: ['{dash.gotMoney}', 'Grahak udhaar ke paise wapas de to yeh dabayein.'], hi: ['{dash.gotMoney}', 'ग्राहक उधार के पैसे वापस दे तो यह दबाएँ।'] },
      { sel: '.tasks .task:nth-child(3)', en: ['{dash.gotStock}', 'Jo saman khatam ho gaya, uski list yahan banti hai.'], hi: ['{dash.gotStock}', 'जो सामान ख़त्म हो गया, उसकी लिस्ट यहाँ बनती है।'] },
      { sel: '.kpis', en: ['Aaj ka hisaab', 'Aaj kitni bikri hui, galle mein kitna cash hai, UPI se kitna aaya aur kitna udhaar diya.'], hi: ['आज का हिसाब', 'आज कितनी बिक्री हुई, गल्ले में कितना कैश है, UPI से कितना आया और कितना उधार दिया।'] },
      { sel: '.dash-grid .card:nth-child(1)', en: ['{dash.last7}', 'Pichhle 7 din ki bikri. Lambi line matlab zyada bikri.'], hi: ['{dash.last7}', 'पिछले 7 दिन की बिक्री। लंबी लाइन मतलब ज़्यादा बिक्री।'] },
      { sel: '.dash-grid .card:nth-child(2)', en: ['{dash.udhaarOut}', 'Grahakon se kitna lena hai, aur neeche supplier ko kitna dena hai.'], hi: ['{dash.udhaarOut}', 'ग्राहकों से कितना लेना है, और नीचे सप्लायर को कितना देना है।'] },
      { sel: '.dash-grid .card:nth-child(3)', en: ['{dash.lowStock}', 'Yeh saman khatam hone wala hai. Neeche ke button se mangwane ki list banayein.'], hi: ['{dash.lowStock}', 'यह सामान ख़त्म होने वाला है। नीचे के बटन से मंगवाने की लिस्ट बनाएँ।'] },
      { sel: '.dash-grid .card:nth-child(4)', en: ['{dash.stock}', 'Dukaan mein abhi kitne rupaye ka saman pada hai.'], hi: ['{dash.stock}', 'दुकान में अभी कितने रुपये का सामान पड़ा है।'] },
      { sel: '.lang', en: ['Bhasha', 'Hindi ya English, jab chahein yahan se badal lein.'], hi: ['भाषा', 'हिंदी या English, जब चाहें यहाँ से बदल लें।'] },
    ],
  },
  {
    page: 'billing',
    steps: [
      { sel: '.scan-input', en: ['Saman ka naam likhein', 'Thoda sa naam likhein, jaise "nal". List aa jayegi. Enter dabayein, saman bill mein aa jayega.'], hi: ['सामान का नाम लिखें', 'थोड़ा सा नाम लिखें, जैसे "नल"। लिस्ट आ जाएगी। Enter दबाएँ, सामान बिल में आ जाएगा।'] },
      { sel: '.hits', open: [{ focus: '.scan-input' }], en: ['Zyada bikne wala saman', 'Box par dabate hi yeh list khulti hai. Seedha naam par dabakar bhi bill mein daal sakte hain.'], hi: ['ज़्यादा बिकने वाला सामान', 'बॉक्स पर दबाते ही यह लिस्ट खुलती है। सीधा नाम पर दबाकर भी बिल में डाल सकते हैं।'] },
      { sel: '.quick', open: [{ type: '.scan-input', text: 'Naya saman' }, '.hit-new'], en: ['Naya saman, wahin ke wahin', 'Naam list mein nahi hai? Likhkar Enter dabayein, daam aur kitna diya bharein. Agli baar ke liye yaad rahega.'], hi: ['नया सामान, वहीं के वहीं', 'नाम लिस्ट में नहीं है? लिखकर Enter दबाएँ, दाम और कितना दिया भरें। अगली बार के लिए याद रहेगा।'] },
      { sel: '.cart .rate', open: pickItem, en: ['{col.rate}', 'Is grahak ko alag daam dena hai to yahan badal dein. Asli daam nahi badlega.'], hi: ['{col.rate}', 'इस ग्राहक को अलग दाम देना है तो यहाँ बदल दें। असली दाम नहीं बदलेगा।'] },
      { sel: '.cart .stepper', open: pickItem, en: ['{col.qty}', 'Kitna saman diya. Plus aur minus dabayein ya number likhein.'], hi: ['{col.qty}', 'कितना सामान दिया। प्लस और माइनस दबाएँ या नंबर लिखें।'] },
      { sel: '.cart .disc', open: pickItem, en: ['{col.disc}', 'Sirf is saman par chhoot. 10 likha to 10% kam.'], hi: ['{col.disc}', 'सिर्फ़ इस सामान पर छूट। 10 लिखा तो 10% कम।'] },
      { sel: '.cart .btn.danger', open: pickItem, en: ['Hatana', 'Galat saman aa gaya? Is se bill se hata dein.'], hi: ['हटाना', 'ग़लत सामान आ गया? इससे बिल से हटा दें।'] },
      { sel: '.summary .cust-fields', open: pickItem, en: ['Grahak ka naam aur mobile', 'Cash bill mein khaali chhod sakte hain. Udhaar mein dono zaroori hain. Purana grahak naam likhte hi mil jata hai.'], hi: ['ग्राहक का नाम और मोबाइल', 'कैश बिल में ख़ाली छोड़ सकते हैं। उधार में दोनों ज़रूरी हैं। पुराना ग्राहक नाम लिखते ही मिल जाता है।'] },
      { sel: '.summary .btn.more', open: pickItem, en: ['{bill.gstDetails}', 'Sirf tab kholein jab grahak apne GST number wala bill maange.'], hi: ['{bill.gstDetails}', 'सिर्फ़ तब खोलें जब ग्राहक अपने GST नंबर वाला बिल माँगे।'] },
      { sel: '.summary .pay-modes', open: pickItem, en: ['Paise kaise diye?', 'Cash, UPI ya card. Baad mein dega to Udhaar dabayein, khate mein apne aap likh jayega.'], hi: ['पैसे कैसे दिए?', 'कैश, UPI या कार्ड। बाद में देगा तो उधार दबाएँ, खाते में अपने आप लिख जाएगा।'] },
      { sel: '.summary .disc-row', open: pickItem, en: ['{bill.discount}', 'Poore bill par chhoot, kitne percent.'], hi: ['{bill.discount}', 'पूरे बिल पर छूट, कितने प्रतिशत।'] },
      { sel: '.summary .grand', open: pickItem, en: ['{bill.total}', 'Grahak se itne paise lene hain.'], hi: ['{bill.total}', 'ग्राहक से इतने पैसे लेने हैं।'] },
      { sel: '.summary .btn.cta', open: pickItem, en: ['{bill.save}', 'Sab theek hai to yeh dabayein. Bill ban jayega aur stock apne aap kam ho jayega.'], hi: ['{bill.save}', 'सब ठीक है तो यह दबाएँ। बिल बन जाएगा और स्टॉक अपने आप कम हो जाएगा।'] },
      { sel: '.preview-actions > .btn.primary', open: [...pickItem, '.summary .btn.cta'], en: ['{bill.print}', 'Bill taiyar hai. Yahan se printer par nikalein.'], hi: ['{bill.print}', 'बिल तैयार है। यहाँ से प्रिंटर पर निकालें।'] },
      { sel: '.preview-actions > .btn.wa', open: [...pickItem, '.summary .btn.cta'], en: ['WhatsApp', 'Grahak ki chat khulegi. Wahan Ctrl+V dabayein, bill aa jayega, phir Enter.'], hi: ['WhatsApp', 'ग्राहक की चैट खुलेगी। वहाँ Ctrl+V दबाएँ, बिल आ जाएगा, फिर Enter।'] },
      { sel: '[data-tour=pdf]', open: [...pickItem, '.summary .btn.cta'], en: ['{bill.savePdf}', 'Bill ki file laptop mein rakhni ho to yeh dabayein.'], hi: ['{bill.savePdf}', 'बिल की फ़ाइल लैपटॉप में रखनी हो तो यह दबाएँ।'] },
      { sel: '[data-tour=next-bill]', open: [...pickItem, '.summary .btn.cta'], en: ['{bill.new}', 'Agle grahak ka bill shuru karne ke liye.'], hi: ['{bill.new}', 'अगले ग्राहक का बिल शुरू करने के लिए।'] },
    ],
  },
  {
    page: 'udhaar',
    steps: [
      { sel: '.due-total', en: ['{udhar.totalDue}', 'Sab grahakon se milakar kitna lena hai.'], hi: ['{udhar.totalDue}', 'सब ग्राहकों से मिलाकर कितना लेना है।'] },
      { sel: '.toolbar .btn.primary', en: ['{cust.add}', 'Purani diary ka udhaar chadhana ho to yahan se naya grahak jodein.'], hi: ['{cust.add}', 'पुरानी डायरी का उधार चढ़ाना हो तो यहाँ से नया ग्राहक जोड़ें।'] },
      { sel: '.modal', open: ['.toolbar .btn.primary'], en: ['Grahak ki jaankari', 'Naam, mobile aur purana baaki likhein, phir {save} dabayein.'], hi: ['ग्राहक की जानकारी', 'नाम, मोबाइल और पुराना बाकी लिखें, फिर {save} दबाएँ।'] },
      { sel: '.toolbar .input', en: ['Dhoondhna', 'Naam ya mobile likhkar grahak dhoondhein.'], hi: ['ढूँढना', 'नाम या मोबाइल लिखकर ग्राहक ढूँढें।'] },
      { sel: '.toolbar .seg', en: ['Kaun pehle dikhe', 'Sabse zyada udhaar, sabse purana udhaar, ya naam se.'], hi: ['कौन पहले दिखे', 'सबसे ज़्यादा उधार, सबसे पुराना उधार, या नाम से।'] },
      { sel: '.toolbar .chip', en: ['{udhar.dueOnly}', 'Ise band karein to woh grahak bhi dikhenge jinka kuch baaki nahi.'], hi: ['{udhar.dueOnly}', 'इसे बंद करें तो वे ग्राहक भी दिखेंगे जिनका कुछ बाकी नहीं।'] },
      { sel: 'tbody tr:first-child .btn.link:first-child', en: ['{udhar.payMila}', 'Grahak ne paise diye? Uske naam ke saamne yeh dabayein.'], hi: ['{udhar.payMila}', 'ग्राहक ने पैसे दिए? उसके नाम के सामने यह दबाएँ।'] },
      { sel: '.pay-modal', open: ['tbody tr:first-child .btn.link:first-child'], en: ['Kitne paise mile', 'Rakam likhein, cash ya UPI chunein aur save karein. Baaki apne aap ghat jayega.'], hi: ['कितने पैसे मिले', 'रकम लिखें, कैश या UPI चुनें और सेव करें। बाकी अपने आप घट जाएगा।'] },
      { sel: 'tbody tr:first-child .btn.link:last-child', en: ['{udhar.khata}', 'Is grahak ka poora hisaab: kab kya liya, kab kitna diya.'], hi: ['{udhar.khata}', 'इस ग्राहक का पूरा हिसाब: कब क्या लिया, कब कितना दिया।'] },
      { sel: '.khata .bill-toggle', open: ['tbody tr:first-child .btn.link:last-child', '.khata .bill-toggle'], en: ['Bill mein kya tha?', 'Bill par dabayein, uska saman neeche khul jata hai.'], hi: ['बिल में क्या था?', 'बिल पर दबाएँ, उसका सामान नीचे खुल जाता है।'] },
      { sel: '.khata .btn.danger', open: ['tbody tr:first-child .btn.link:last-child'], en: ['{udhar.undo}', 'Galat payment likh diya? Is se kaat dein.'], hi: ['{udhar.undo}', 'ग़लत पेमेंट लिख दिया? इससे काट दें।'] },
      { sel: '.khata-actions .btn:nth-child(2)', open: ['tbody tr:first-child .btn.link:last-child'], en: ['{udhar.printSt}', 'Grahak ko hisaab dena ho to yeh dabayein. Print ya WhatsApp, dono ho jayega.'], hi: ['{udhar.printSt}', 'ग्राहक को हिसाब देना हो तो यह दबाएँ। प्रिंट या WhatsApp, दोनों हो जाएगा।'] },
      { sel: '.st-ask', open: ['tbody tr:first-child .btn.link:last-child', '.khata-actions .btn:nth-child(2)'], en: ['Items dikhane hain?', 'Har baar poochega: sirf hisaab, ya har bill ke items ke saath.'], hi: ['आइटम दिखाने हैं?', 'हर बार पूछेगा: सिर्फ़ हिसाब, या हर बिल के आइटम के साथ।'] },
    ],
  },
  {
    page: 'items',
    steps: [
      { sel: '.toolbar .btn.primary', en: ['{items.add}', 'Dukaan ka saman yahan se jodein.'], hi: ['{items.add}', 'दुकान का सामान यहाँ से जोड़ें।'] },
      { sel: field(1), open: ['.toolbar .btn.primary'], en: ['{f.name}', 'Naam size ke saath likhein, jaise "Kohni 3/4".'], hi: ['{f.name}', 'नाम साइज़ के साथ लिखें, जैसे "कोहनी 3/4"।'] },
      { sel: field(3), open: ['.toolbar .btn.primary'], en: ['{f.salePrice}', 'Grahak ko kitne mein bechte hain.'], hi: ['{f.salePrice}', 'ग्राहक को कितने में बेचते हैं।'] },
      { sel: field(4), open: ['.toolbar .btn.primary'], en: ['{f.purchasePrice}', 'Aapko kitne mein padta hai. Grahak ko nahi dikhta.'], hi: ['{f.purchasePrice}', 'आपको कितने में पड़ता है। ग्राहक को नहीं दिखता।'] },
      { sel: field(5), open: ['.toolbar .btn.primary'], en: ['{f.qty}', 'Abhi dukaan mein kitna hai. Pata nahi to khaali chhod dein.'], hi: ['{f.qty}', 'अभी दुकान में कितना है। पता नहीं तो ख़ाली छोड़ दें।'] },
      { sel: field(6), open: ['.toolbar .btn.primary'], en: ['{f.unit}', 'Piece, box, kilo ya meter: jaise bikta hai.'], hi: ['{f.unit}', 'पीस, बॉक्स, किलो या मीटर: जैसे बिकता है।'] },
      { sel: '.modal .btn.more', open: ['.toolbar .btn.primary'], en: ['{f.more}', 'Expiry, doosre naam jaise cheezein. Zaroori nahi hai.'], hi: ['{f.more}', 'एक्सपायरी, दूसरे नाम जैसी चीज़ें। ज़रूरी नहीं है।'] },
      { sel: '.modal-foot .btn.primary', open: ['.toolbar .btn.primary'], en: ['{save}', 'Yeh dabate hi saman list mein aa jayega.'], hi: ['{save}', 'यह दबाते ही सामान लिस्ट में आ जाएगा।'] },
      { sel: '.toolbar .input', en: ['Dhoondhna', 'Naam likhkar koi bhi saman dhoondhein.'], hi: ['ढूँढना', 'नाम लिखकर कोई भी सामान ढूँढें।'] },
      { sel: 'tbody tr:first-child .btn.link:first-child', en: ['{edit}', 'Daam badalna ho ya stock theek karna ho to yeh dabayein.'], hi: ['{edit}', 'दाम बदलना हो या स्टॉक ठीक करना हो तो यह दबाएँ।'] },
      { sel: 'tbody tr:first-child .btn.danger', en: ['{delete}', 'Jo saman ab nahi bechte, use hata dein. Purane bill waise hi rahenge.'], hi: ['{delete}', 'जो सामान अब नहीं बेचते, उसे हटा दें। पुराने बिल वैसे ही रहेंगे।'] },
      { sel: '.toolbar > .btn.link', en: ['{items.more}', 'Kam zaroorat wale button iske andar hain.'], hi: ['{items.more}', 'कम ज़रूरत वाले बटन इसके अंदर हैं।'] },
      { sel: '.toolbar + .toolbar', open: ['.toolbar > .btn.link'], en: ['Chhaantna aur file', 'Sirf kam stock ya expiry wala saman dekhein. File se poori list ek saath bhi aa sakti hai.'], hi: ['छाँटना और फ़ाइल', 'सिर्फ़ कम स्टॉक या एक्सपायरी वाला सामान देखें। फ़ाइल से पूरी लिस्ट एक साथ भी आ सकती है।'] },
    ],
  },
  {
    page: 'purchases',
    steps: [
      { sel: '.scan-input', en: ['Kya khatam hai?', 'Khatam saman ka naam likhein aur Enter dabayein. List mein jud jayega.'], hi: ['क्या ख़त्म है?', 'ख़त्म सामान का नाम लिखें और Enter दबाएँ। लिस्ट में जुड़ जाएगा।'] },
      { sel: '.order-qty', en: ['{ord.qty}', 'Kitna mangwana hai. Khaali bhi chhod sakte hain.'], hi: ['{ord.qty}', 'कितना मंगवाना है। ख़ाली भी छोड़ सकते हैं।'] },
      { sel: '.order > .btn', en: ['{ord.came}', 'Saman dukaan par aa jaye to yeh dabayein.'], hi: ['{ord.came}', 'सामान दुकान पर आ जाए तो यह दबाएँ।'] },
      { sel: '.order-came', open: ['.order > .btn'], en: ['{ord.howMany}', 'Jitna aaya utna likhein. Stock apne aap badh jayega.'], hi: ['{ord.howMany}', 'जितना आया उतना लिखें। स्टॉक अपने आप बढ़ जाएगा।'] },
      { sel: '.order > .btn.danger', en: ['Hatana', 'Nahi mangwana? List se hata dein.'], hi: ['हटाना', 'नहीं मंगवाना? लिस्ट से हटा दें।'] },
      { sel: '.order-foot .btn.wa', en: ['{ord.send}', 'Supplier chunein. WhatsApp mein list likhi hui khulegi, bas Enter dabayein.'], hi: ['{ord.send}', 'सप्लायर चुनें। WhatsApp में लिस्ट लिखी हुई खुलेगी, बस Enter दबाएँ।'] },
      { sel: '.low-list', en: ['{ord.low}', 'App khud batata hai kya kam bacha hai. Naam par dabayein, list mein aa jayega.'], hi: ['{ord.low}', 'ऐप ख़ुद बताता है क्या कम बचा है। नाम पर दबाएँ, लिस्ट में आ जाएगा।'] },
      { sel: '.more-bills', en: ['{ord.bills}', 'Sirf unke liye jo kharid par GST wapas lete hain.'], hi: ['{ord.bills}', 'सिर्फ़ उनके लिए जो ख़रीद पर GST वापस लेते हैं।'] },
    ],
  },
  {
    page: 'suppliers',
    steps: [
      { sel: '.toolbar .btn.primary', en: ['{sup.add}', 'Jis se saman lete hain uska naam, mobile aur purana baaki yahan jodein.'], hi: ['{sup.add}', 'जिससे सामान लेते हैं उसका नाम, मोबाइल और पुराना बाकी यहाँ जोड़ें।'] },
      { sel: 'tbody tr:first-child .btn.link:nth-child(1)', en: ['{sup.goods}', 'Udhaar par saman liya to rakam likhein. Dena badh jayega.'], hi: ['{sup.goods}', 'उधार पर सामान लिया तो रकम लिखें। देना बढ़ जाएगा।'] },
      { sel: 'tbody tr:first-child .btn.link:nth-child(2)', en: ['{sup.payDiya}', 'Supplier ko paise diye to yahan likhein. Dena ghat jayega.'], hi: ['{sup.payDiya}', 'सप्लायर को पैसे दिए तो यहाँ लिखें। देना घट जाएगा।'] },
      { sel: 'tbody tr:first-child .btn.link:nth-child(3)', en: ['{udhar.khata}', 'Is supplier ka poora hisaab. Yahan se print ya WhatsApp bhi hota hai.'], hi: ['{udhar.khata}', 'इस सप्लायर का पूरा हिसाब। यहाँ से प्रिंट या WhatsApp भी होता है।'] },
      { sel: '.due-total', en: ['{sup.totalToPay}', 'Sab supplier ko milakar kitna dena hai.'], hi: ['{sup.totalToPay}', 'सब सप्लायर को मिलाकर कितना देना है।'] },
    ],
  },
  {
    page: 'bills',
    steps: [
      { sel: '.toolbar', en: ['Purane bill', 'Tareekh chunein, us din ke bill dikhenge. Pehle se aaj ki tareekh hai.'], hi: ['पुराने बिल', 'तारीख़ चुनें, उस दिन के बिल दिखेंगे। पहले से आज की तारीख़ है।'] },
      { sel: '.toolbar .chip', en: ['{udhar.billsOnly}', 'Sirf udhaar wale bill dekhne ke liye.'], hi: ['{udhar.billsOnly}', 'सिर्फ़ उधार वाले बिल देखने के लिए।'] },
      { sel: 'tbody tr:first-child .btn.link', en: ['{view}', 'Bill dobara kholein: phir se print karein ya WhatsApp par bhejein.'], hi: ['{view}', 'बिल दोबारा खोलें: फिर से प्रिंट करें या WhatsApp पर भेजें।'] },
      { sel: '.preview-actions .danger-outline', open: ['tbody tr:first-child .btn.link'], en: ['{bill.cancel}', 'Galat bill ban gaya? Cancel karein, saman wapas stock mein aa jayega.'], hi: ['{bill.cancel}', 'ग़लत बिल बन गया? रद्द करें, सामान वापस स्टॉक में आ जाएगा।'] },
    ],
  },
  {
    page: 'reports',
    steps: [
      { sel: '.toolbar .chip:nth-child(1)', en: ['{rep.tab.gst}', 'Mahine ka GST hisaab. Yeh aapke CA ke kaam ka hai.'], hi: ['{rep.tab.gst}', 'महीने का GST हिसाब। यह आपके CA के काम का है।'] },
      { sel: '.toolbar .chip:nth-child(2)', open: ['.toolbar .chip:nth-child(2)'], en: ['{rep.tab.stock}', 'Kaun sa saman kitna pada hai aur kitne ka hai.'], hi: ['{rep.tab.stock}', 'कौन सा सामान कितना पड़ा है और कितने का है।'] },
      { sel: '.toolbar .chip:nth-child(3)', open: ['.toolbar .chip:nth-child(3)'], en: ['{rep.tab.registers}', 'CA maange to yahan se file nikalkar bhej dein.'], hi: ['{rep.tab.registers}', 'CA माँगे तो यहाँ से फ़ाइल निकालकर भेज दें।'] },
    ],
  },
  {
    page: 'settings',
    steps: [
      { sel: '[data-tour=set-tour]', en: ['{tour.sec}', 'Kuch bhool jayein to yahan se dobara dekhein. Sirf ek screen ka tour bhi chala sakte hain.'], hi: ['{tour.sec}', 'कुछ भूल जाएँ तो यहाँ से दोबारा देखें। सिर्फ़ एक स्क्रीन का टूर भी चला सकते हैं।'] },
      { sel: '[data-tour=set-theme]', en: ['{theme.sec}', 'Screen kaali ya safed, jo aankhon ko accha lage.'], hi: ['{theme.sec}', 'स्क्रीन काली या सफ़ेद, जो आँखों को अच्छा लगे।'] },
      { sel: '[data-tour=set-shop]', en: ['{settings.sec.shop}', 'Dukaan ka naam, phone aur pata. Yeh har bill par chhapta hai.'], hi: ['{settings.sec.shop}', 'दुकान का नाम, फ़ोन और पता। यह हर बिल पर छपता है।'] },
      { sel: '[data-tour=set-gst]', en: ['{gst.sec}', 'GST number mile to yahan bharein. Bill apne aap GST wale ban jayenge.'], hi: ['{gst.sec}', 'GST नंबर मिले तो यहाँ भरें। बिल अपने आप GST वाले बन जाएँगे।'] },
      { sel: '[data-tour=set-billing]', en: ['{settings.sec.billing}', 'Bill banate waqt grahak ki kitni jaankari maangni hai.'], hi: ['{settings.sec.billing}', 'बिल बनाते वक़्त ग्राहक की कितनी जानकारी माँगनी है।'] },
      { sel: '[data-tour=set-print]', en: ['{settings.sec.print}', 'Bada A4 kagaz ya chhoti parchi: apne printer ke hisaab se chunein.'], hi: ['{settings.sec.print}', 'बड़ा A4 काग़ज़ या छोटी पर्ची: अपने प्रिंटर के हिसाब से चुनें।'] },
      { sel: '[data-tour=set-qr]', en: ['{settings.sec.qr}', 'Apna UPI QR yahan daalein. Har bill par chhapega.'], hi: ['{settings.sec.qr}', 'अपना UPI QR यहाँ डालें। हर बिल पर छपेगा।'] },
      { sel: '.savebar .btn', en: ['{save}', 'Kuch bhi badla ho to yeh zaroor dabayein.'], hi: ['{save}', 'कुछ भी बदला हो तो यह ज़रूर दबाएँ।'] },
      { sel: '.bak-actions .btn.primary', en: ['{bak.now}', 'Hisaab ki copy roz apne aap banti hai. Abhi banani ho to yeh dabayein.'], hi: ['{bak.now}', 'हिसाब की कॉपी रोज़ अपने आप बनती है। अभी बनानी हो तो यह दबाएँ।'] },
      { sel: '.bak-folder', en: ['{bak.folder}', 'Pendrive ka folder chunein. Laptop kharab hua to bhi hisaab bacha rahega.'], hi: ['{bak.folder}', 'पेनड्राइव का फ़ोल्डर चुनें। लैपटॉप ख़राब हुआ तो भी हिसाब बचा रहेगा।'] },
      { sel: '.upd', en: ['{upd.title}', 'Internet ho to app khud naya ho jata hai. Yahan se bhi dekh sakte hain.'], hi: ['{upd.title}', 'इंटरनेट हो तो ऐप ख़ुद नया हो जाता है। यहाँ से भी देख सकते हैं।'] },
    ],
  },
];
