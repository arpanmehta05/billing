import type { Action } from './act';
import type { TourPage } from './steps';

/** One small job. First the app does it to show how, then it is taken back and the shopkeeper does it by hand. */
export interface Task {
  page: TourPage;
  /** from a freshly opened page to the moment before this step */
  open?: Action[];
  /** `open` saves something itself: start from the shop as it was before the previous step */
  before?: boolean;
  /** the step itself, as the demo does it */
  demo: Action[];
  /** what is framed: every one of these that is on the screen */
  sel: string[];
  /** goes on by itself as soon as this is on the screen (or gone, with "!") */
  until: string;
  /** a box to fill: true once it is filled well enough to go on. The step still goes on by itself on `until`. */
  filled?: (v: string) => boolean;
  en: [string, string];
  hi: [string, string];
}

const SEARCH = ['.scan-input', '.hits', '.quick'];
const PREVIEW = '.preview-overlay';
const row = (n: number) => `tbody tr:first-child .btn.link:nth-child(${n})`;
const positive = (v: string) => Number(v) > 0;
const NEVER = '.never';

const SAVE = '.summary .btn.cta';
const NEXT_BILL = '[data-tour=next-bill]';
const CREDIT = '.summary .pay-modes button:last-child';
const search = (text: string): Action[] => [{ type: '.scan-input', text }, { enter: '.scan-input' }];
const nal: Action[] = [...search('nal'), '.cart .stepper button:last-child'];
const price: Action = { type: '#q-price', text: '150' };
const name: Action = { type: '.summary .cust-fields .field:nth-child(1) input', text: 'Ramesh' };
const mobile: Action = { type: '.summary .cust-fields .field:nth-child(2) input', text: '9876543210' };
const amount = (text: string): Action => ({ type: '.pay-modal .big-amt', text });
const PAY_SAVE = '.pay-modal .modal-foot .btn.primary';
const NAV = { udhaar: '.nav-group:nth-child(1) .nav-item:nth-child(3)', orders: '.nav-group:nth-child(2) .nav-item:nth-child(2)', suppliers: '.nav-group:nth-child(2) .nav-item:nth-child(3)' };

/** cash bill -> new item on udhaar -> money back -> ordering -> supplier. {key} = the words on that button */
export const PRACTICE: Task[] = [
  { page: 'home', demo: ['.new-bill'],
    sel: ['.new-bill'], until: '.scan-input', en: ['Pehla bill banate hain', 'Ek grahak nal lene aaya hai. "{nav.billing}" dabayein.'], hi: ['पहला बिल बनाते हैं', 'एक ग्राहक नल लेने आया है। "{nav.billing}" दबाएँ।'] },
  { page: 'billing', demo: search('nal'),
    sel: SEARCH, until: '.cart .stepper', en: ['Saman dhoondhein', '"nal" likhein aur Enter dabayein.'], hi: ['सामान ढूँढें', '"nal" लिखें और Enter दबाएँ।'] },
  { page: 'billing', open: search('nal'), demo: ['.cart .stepper button:last-child'],
    sel: ['.cart .stepper'], until: NEVER, filled: (v) => Number(v) > 1, en: ['Kitne diye?', 'Grahak ko 2 chahiye. Plus dabayein ya 2 likhein.'], hi: ['कितने दिए?', 'ग्राहक को 2 चाहिए। प्लस दबाएँ या 2 लिखें।'] },
  { page: 'billing', open: nal, demo: [SAVE],
    sel: ['.summary .btn.cta'], until: PREVIEW, en: ['Bill save karein', 'Paise cash mile, woh pehle se chuna hai. "{bill.save}" dabayein.'], hi: ['बिल सेव करें', 'पैसे कैश मिले, वह पहले से चुना है। "{bill.save}" दबाएँ।'] },
  { page: 'billing', before: true, open: [...nal, SAVE], demo: [NEXT_BILL],
    sel: ['[data-tour=next-bill]'], until: `!${PREVIEW}`, en: ['Shabash! Bill ban gaya', 'Yahin se print ya WhatsApp hota hai. Ab agla bill: "{bill.new}" dabayein.'], hi: ['शाबाश! बिल बन गया', 'यहीं से प्रिंट या WhatsApp होता है। अब अगला बिल: "{bill.new}" दबाएँ।'] },

  { page: 'billing', demo: search('balti'),
    sel: SEARCH, until: '.quick', en: ['Naya saman', 'Balti aapki list mein nahi hai. "balti" likhein aur Enter dabayein.'], hi: ['नया सामान', 'बाल्टी आपकी लिस्ट में नहीं है। "balti" लिखें और Enter दबाएँ।'] },
  { page: 'billing', open: search('balti'), demo: [price],
    sel: ['#q-price'], until: '!.quick', filled: positive, en: ['Balti ka daam', '150 likhein.'], hi: ['बाल्टी का दाम', '150 लिखें।'] },
  { page: 'billing', open: [...search('balti'), price], demo: ['.quick-add'],
    sel: ['.quick-add'], until: '!.quick', en: ['Bill mein daalein', '"{quick.add}" dabayein. Balti aapki list mein bhi jud jayegi.'], hi: ['बिल में डालें', '"{quick.add}" दबाएँ। बाल्टी आपकी लिस्ट में भी जुड़ जाएगी।'] },
  { page: 'billing', open: search('balti'), demo: [CREDIT],
    sel: ['.summary .pay-modes button:last-child'], until: '.summary .pay-modes button:last-child.on', en: ['Grahak baad mein paise dega', '"{pay.credit}" dabayein.'], hi: ['ग्राहक बाद में पैसे देगा', '"{pay.credit}" दबाएँ।'] },
  { page: 'billing', open: [...search('balti'), CREDIT], demo: [name],
    sel: ['.summary .cust-fields .field:nth-child(1)'], until: NEVER, filled: (v) => !!v.trim(), en: ['Grahak ka naam', 'Udhaar mein naam zaroori hai. "Ramesh" likhein.'], hi: ['ग्राहक का नाम', 'उधार में नाम ज़रूरी है। "Ramesh" लिखें।'] },
  { page: 'billing', open: [...search('balti'), CREDIT, name], demo: [mobile],
    sel: ['.summary .cust-fields .field:nth-child(2)'], until: NEVER, filled: (v) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, '')), en: ['Mobile number', 'Practice ke liye 9876543210 likhein.'], hi: ['मोबाइल नंबर', 'अभ्यास के लिए 9876543210 लिखें।'] },
  { page: 'billing', open: [...search('balti'), CREDIT, name, mobile], demo: [SAVE],
    sel: ['.summary .btn.cta'], until: PREVIEW, en: ['Udhaar ka bill', '"{bill.save}" dabayein. Ramesh ke khate mein apne aap likh jayega.'], hi: ['उधार का बिल', '"{bill.save}" दबाएँ। रमेश के खाते में अपने आप लिख जाएगा।'] },
  { page: 'billing', before: true, open: [...search('balti'), CREDIT, name, mobile, SAVE], demo: [NEXT_BILL],
    sel: ['[data-tour=next-bill]'], until: `!${PREVIEW}`, en: ['Udhaar bill ban gaya', '"{bill.new}" dabakar ise band karein.'], hi: ['उधार बिल बन गया', '"{bill.new}" दबाकर इसे बंद करें।'] },

  { page: 'billing', demo: [NAV.udhaar],
    sel: ['.nav-group:nth-child(1) .nav-item:nth-child(3)'], until: '.due-total', en: ['Ab Ramesh paise dene aaya', '"{nav.udhaar}" kholein.'], hi: ['अब रमेश पैसे देने आया', '"{nav.udhaar}" खोलें।'] },
  { page: 'udhaar', demo: [row(2)],
    sel: [row(2)], until: '.khata .bill-toggle', en: ['Ramesh ka khata', '"{udhar.khata}" dabayein.'], hi: ['रमेश का खाता', '"{udhar.khata}" दबाएँ।'] },
  { page: 'udhaar', open: [row(2)], demo: ['.khata .bill-toggle'],
    sel: ['.khata .bill-toggle'], until: '.mini-bill', en: ['"Maine kya liya tha?"', 'Ramesh pooch raha hai. Bill par dabayein, saman dikh jayega.'], hi: ['"मैंने क्या लिया था?"', 'रमेश पूछ रहा है। बिल पर दबाएँ, सामान दिख जाएगा।'] },
  { page: 'udhaar', open: [row(2), '.khata .bill-toggle'], demo: ['.khata-actions .btn.primary'],
    sel: ['.khata-actions .btn.primary'], until: '.pay-modal', en: ['Paise mile', 'Ramesh ne 100 rupaye diye. "{udhar.payMila}" dabayein.'], hi: ['पैसे मिले', 'रमेश ने 100 रुपये दिए। "{udhar.payMila}" दबाएँ।'] },
  { page: 'udhaar', open: [row(2), '.khata-actions .btn.primary'], demo: [amount('100')],
    sel: ['.pay-modal .big-amt'], until: '!.pay-modal', filled: positive, en: ['Kitne mile?', '100 likhein.'], hi: ['कितने मिले?', '100 लिखें।'] },
  { page: 'udhaar', open: [row(2), '.khata-actions .btn.primary', amount('100')], demo: [PAY_SAVE],
    sel: ['.pay-modal .modal-foot .btn.primary'], until: '!.pay-modal', en: ['Save karein', '"{udhar.saveReceived}" dabayein.'], hi: ['सेव करें', '"{udhar.saveReceived}" दबाएँ।'] },
  { page: 'udhaar', open: [row(2)], demo: ['.khata-head .btn.icon'],
    sel: ['.khata-head .btn.icon'], until: '!.khata', en: ['Dekhiye, baaki kam ho gaya', 'Ab khata band karein.'], hi: ['देखिए, बाकी कम हो गया', 'अब खाता बंद करें।'] },

  { page: 'udhaar', demo: [NAV.orders],
    sel: ['.nav-group:nth-child(2) .nav-item:nth-child(2)'], until: '.orders', en: ['Saman mangwana', 'Tape khatam ho raha hai. "{nav.purchases}" kholein.'], hi: ['सामान मंगवाना', 'टेप ख़त्म हो रहा है। "{nav.purchases}" खोलें।'] },
  { page: 'purchases', demo: ['.low-list .chip'],
    sel: ['.low-list .chip'], until: '.order .btn', en: ['App ne khud bataya', 'Tape kam bacha hai. Us par dabayein, list mein aa jayega.'], hi: ['ऐप ने ख़ुद बताया', 'टेप कम बचा है। उस पर दबाएँ, लिस्ट में आ जाएगा।'] },
  { page: 'purchases', demo: ['.order > .btn:not(.danger)'],
    sel: ['.order > .btn:not(.danger)'], until: '.order-came', en: ['Saman aa gaya', 'Supplier Tape de gaya. "{ord.came}" dabayein.'], hi: ['सामान आ गया', 'सप्लायर टेप दे गया। "{ord.came}" दबाएँ।'] },
  { page: 'purchases', open: ['.order > .btn:not(.danger)'], demo: ['.order-came .btn.primary'],
    sel: ['.order-came'], until: '!.order-came', en: ['Kitna aaya?', 'Number dekh lein aur "{ord.addStock}" dabayein.'], hi: ['कितना आया?', 'नंबर देख लें और "{ord.addStock}" दबाएँ।'] },

  { page: 'purchases', demo: [NAV.suppliers],
    sel: ['.nav-group:nth-child(2) .nav-item:nth-child(3)'], until: row(3), en: ['Supplier ka hisaab', 'Yeh saman udhaar par aaya. "{nav.suppliers}" kholein.'], hi: ['सप्लायर का हिसाब', 'यह सामान उधार पर आया। "{nav.suppliers}" खोलें।'] },
  { page: 'suppliers', demo: [row(1)],
    sel: [row(1)], until: '.pay-modal', en: ['Kitne ka saman liya', '"{sup.goods}" dabayein.'], hi: ['कितने का सामान लिया', '"{sup.goods}" दबाएँ।'] },
  { page: 'suppliers', open: [row(1)], demo: [amount('500')],
    sel: ['.pay-modal .big-amt'], until: '!.pay-modal', filled: positive, en: ['Rakam', '500 likhein.'], hi: ['रकम', '500 लिखें।'] },
  { page: 'suppliers', open: [row(1), amount('500')], demo: [PAY_SAVE],
    sel: ['.pay-modal .modal-foot .btn.primary'], until: '!.pay-modal', en: ['Save karein', '"{save}" dabayein. Sharma Pipes ko dena badh jayega.'], hi: ['सेव करें', '"{save}" दबाएँ। Sharma Pipes को देना बढ़ जाएगा।'] },
];
