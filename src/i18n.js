// English is written in the code and doubles as the key; Farsi is looked up here.
import { data } from './store.js';

const FA = {
  // sections
  year: 'سال', journal: 'دفتر', sleep: 'خواب', shelf: 'قفسه', 'good moments': 'لحظه‌های خوب',
  lab: 'کارگاه', settings: 'تنظیمات',

  // buttons
  done: 'تمام', close: 'بستن', delete: 'حذف', 'delete?': 'حذف؟', add: 'افزودن', today: 'امروز', 'log today': 'ثبت امروز',

  // beside the grids
  '2027 is almost here': '۲۰۲۷ نزدیک است',
  'that was your year': 'این هم از سال تو',
  'day {n} of {total}': 'روز {n} از {total}',
  'open january 1': 'باز کردن ۱ ژانویه',
  'edit today': 'ویرایش امروز',
  'fill in today': 'ثبت امروز',
  rough: 'سخت', great: 'عالی',
  'how was it?': 'چطور بود؟',
  'a line about the day': 'یک خط دربارهٔ امروز',
  'small note': 'یادداشت کوتاه',
  'nothing yet': 'هنوز چیزی نیست',
  'previous month': 'ماه قبل', 'next month': 'ماه بعد',
  'rating {n} of {total}': 'امتیاز {n} از {total}',

  // sleep
  'night owl': 'شب‌زنده‌دار', restless: 'بی‌قرار', terrible: 'خیلی بد', fair: 'متوسط', good: 'خوب',
  'no sleep': 'نخوابیدم',
  'to bed': 'خوابیدم', 'woke up': 'بیدار شدم',
  '{h}h {m}m': '{h} ساعت و {m} دقیقه', '{h}h': '{h} ساعت',
  'your first night is january 1': 'اولین شب تو ۱ ژانویه است',
  'not logged yet': 'هنوز ثبت نشده',
  'log january 1': 'ثبت ۱ ژانویه',
  'best is in bed by 10 pm and up at 6 am': 'بهترین حالت: خواب تا ۱۰ شب و بیداری ۶ صبح',
  hour: 'ساعت', minute: 'دقیقه', 'am or pm': 'قبل یا بعد از ظهر', am: 'ق.ظ', pm: 'ب.ظ',

  // writing and shelf
  'add the first one': 'اولی را اضافه کن',
  'write whatever you like': 'هر چه دوست داری بنویس',
  'an empty page': 'یک صفحهٔ خالی',
  'something good that happened': 'یک اتفاق خوب',
  'nothing collected yet': 'هنوز چیزی جمع نشده',
  'a good moment': 'یک لحظهٔ خوب',
  date: 'تاریخ', text: 'متن',
  'on the shelf': 'توی قفسه',
  book: 'کتاب', film: 'فیلم', game: 'بازی', books: 'کتاب‌ها', films: 'فیلم‌ها', games: 'بازی‌ها',
  series: 'سریال', album: 'آلبوم', albums: 'آلبوم‌ها', podcast: 'پادکست', podcasts: 'پادکست‌ها',
  custom: 'دلخواه', 'name the category': 'نام دسته',
  title: 'عنوان', verdict: 'نظر من',
  'nothing on the shelf yet': 'قفسه هنوز خالی است',

  // lab and custom sections
  'did i do it?': 'انجامش دادم؟', 'how much?': 'چقدر؟', 'just a note': 'فقط یادداشت',
  'pick a color, rough to great': 'یک رنگ انتخاب کن، از سخت تا عالی',
  'one tap, yes or no': 'با یک لمس، بله یا نه',
  'a number, deeper color means more': 'یک عدد؛ رنگ پررنگ‌تر یعنی بیشتر',
  'write a line or two': 'یکی دو خط بنویس',
  'did you do it?': 'انجامش دادی؟', yes: 'بله', no: 'نه', note: 'یادداشت',
  'rated {n} of {total}': 'امتیاز {n} از {total}',
  logged: 'ثبت شد', 'starts january 1': 'از ۱ ژانویه شروع می‌شود',
  less: 'کم', more: 'زیاد',
  'nothing logged yet. press “today” to start': 'هنوز چیزی ثبت نشده. برای شروع «امروز» را بزن',
  preview: 'پیش‌نمایش', 'new section': 'بخش جدید', 'a line about today…': 'یک خط دربارهٔ امروز…',
  'workouts, reading, water…': 'ورزش، مطالعه، آب…',
  'and let me add a note': 'و بشود یادداشت هم نوشت',
  'give it a name first': 'اول یک اسم برایش بگذار',
  'what do you want to track?': 'چه چیزی را می‌خواهی دنبال کنی؟',
  'what will you answer each day?': 'هر روز به چه سؤالی جواب می‌دهی؟',
  'create section': 'ساختن بخش', 'your sections': 'بخش‌های تو',

  // settings
  theme: 'پوسته', linen: 'کتان', matcha: 'ماچا', graphite: 'گرافیت', clay: 'سفال', walnut: 'گردو', dusk: 'شامگاه',
  animations: 'انیمیشن‌ها', full: 'کامل', calm: 'آرام',
  'quiet and gentle, with soft fades': 'ملایم و بی‌صدا، با محو شدن نرم',
  'springy, with things flowing into place': 'پرجنب‌وجوش، هر چیز روان سر جایش می‌نشیند',
  'second device': 'دستگاه دوم', off: 'خاموش', on: 'روشن',
  'turn on to sync with your phone': 'برای همگام‌سازی با گوشی روشنش کن',
  'turn on to sync with your pc': 'برای همگام‌سازی با کامپیوتر روشنش کن',
  'type these into daybook on your phone': 'این‌ها را در Daybook روی گوشی وارد کن',
  address: 'نشانی', code: 'کد', 'no wi-fi found': 'وای‌فای پیدا نشد',
  'linked to {address}': 'وصل به {address}', 'not linked yet': 'هنوز وصل نشده',
  change: 'تغییر', 'link your pc': 'وصل کردن کامپیوتر',
  sections: 'بخش‌ها', 'untick to hide, arrows to reorder': 'برای پنهان کردن تیک را بردار؛ با فلش‌ها جابه‌جا کن',
  'move {name} up': 'بردن {name} به بالا', 'move {name} down': 'بردن {name} به پایین',
  'your journal is saved only in app files on this phone, not in an online database or account. if you delete the app, everything is permanently lost, and reinstalling won’t bring it back.':
    'نوشته‌هایت فقط در فایل‌های برنامه روی همین گوشی ذخیره می‌شود، نه در پایگاه دادهٔ آنلاین یا حساب کاربری. اگر برنامه را حذف کنی، همه‌چیز برای همیشه از بین می‌رود و با نصب دوباره برنمی‌گردد.',

  // sync
  sync: 'همگام‌سازی', 'syncing…': 'در حال همگام‌سازی…', synced: 'همگام شد', 'wrong code': 'کد اشتباه است',
  'sync failed': 'همگام‌سازی ناموفق بود', 'can’t find your pc': 'کامپیوترت پیدا نشد',
  'waiting for your phone…': 'منتظر گوشی…', 'open daybook on your phone': 'Daybook را روی گوشی باز کن',
  'both are in daybook’s settings on your pc': 'هر دو در تنظیمات Daybook روی کامپیوتر هستند',

  // alignment
  'align to the right': 'راست‌چین', 'align to the left': 'چپ‌چین',

  // the title bar's menu
  maximize: 'بزرگ کردن', restore: 'بازگرداندن',

  // a note with a night
  'add a dream or note': 'افزودن خواب دیشب یا یادداشت', 'a dream, or anything about the night': 'خوابی که دیدی، یا هر چیزی از آن شب',
  'clear search': 'پاک کردن جست‌وجو',

  'notifications are turned off in windows settings, so this can’t show': 'اعلان‌ها در تنظیمات ویندوز خاموش است، برای همین نمایش داده نمی‌شود',

  // search
  'search your writing': 'جست‌وجو در نوشته‌ها', 'nothing found': 'چیزی پیدا نشد',

  // the evening reminder
  'evening reminder': 'یادآور شبانه', 'remind me at': 'ساعت یادآوری',
  'one quiet note a day, at the time you choose': 'روزی یک یادآوری آرام، ساعتی که خودت انتخاب می‌کنی',
  'allow notifications for daybook in your phone’s settings': 'اعلان‌های Daybook را در تنظیمات گوشی روشن کن',
  'how was today?': 'امروز چطور بود؟',
  'a line or two, before it slips away': 'یکی دو خط، پیش از آن‌که از یاد برود',
  'the page is waiting, no rush': 'صفحه منتظرت است، عجله‌ای نیست',
  'one thing worth keeping from today?': 'یک چیزِ ماندنی از امروز؟',
  'a quiet minute for your day': 'یک دقیقهٔ آرام برای امروزت',
  'what made you pause today?': 'امروز چه چیزی تو را به فکر برد؟',
  'a small moment, before sleep': 'یک لحظهٔ کوچک، پیش از خواب',
  'how did the day feel?': 'امروز چه حالی داشت؟',
  'set the day down gently': 'روز را آرام زمین بگذار',
  'anything you’d like to remember?': 'چیزی هست که بخواهی به یاد بماند؟',

  // ten more for the reminder
  'what was the best part?': 'بهترین قسمت امروز چه بود؟',
  'even one word counts': 'حتی یک کلمه هم کافی است',
  'something small made today yours': 'چه چیز کوچکی امروز را مالِ تو کرد؟',
  'before the lights go out': 'پیش از آن‌که چراغ‌ها خاموش شوند',
  'what would you like to leave here?': 'چه چیزی را می‌خواهی این‌جا بگذاری؟',
  'today happened once. keep a little': 'امروز فقط یک بار بود. کمی از آن را نگه دار',
  'who was in your day?': 'امروز چه کسی کنارت بود؟',
  'slow down for a line': 'برای یک خط، آرام‌تر',
  'what color was today?': 'امروز چه رنگی بود؟',
  'your page kept your place': 'صفحه جایت را نگه داشته است',

  // another year
  'open december 31': 'باز کردن ۳۱ دسامبر', 'log december 31': 'ثبت ۳۱ دسامبر',
  'previous year': 'سال قبل', 'next year': 'سال بعد',
  '{passed} of {total} days of {year} have passed': '{passed} روز از {total} روز سال {year} گذشته است',

  // the lock
  'a PIN or password of its own': 'رمز عددی یا گذرواژهٔ خودش', PIN: 'رمز عددی', password: 'گذرواژه', 'PIN or password': 'رمز یا گذرواژه',
  set: 'تعیین', 'set a PIN or password': 'رمز یا گذرواژه بگذار', 'type it again': 'دوباره بنویس', save: 'ذخیره',
  '4 to 8 digits': '۴ تا ۸ رقم', 'at least 4 characters': 'دست‌کم ۴ نویسه', 'the two don’t match': 'دو تا یکی نیستند',
  'that’s not it': 'درست نیست', 'too many tries. wait half a minute': 'تلاش زیاد بود. نیم دقیقه صبر کن', 'forgot it?': 'فراموشش کردی؟',
  'forgot it? your phone’s screen lock lets you set a new one': 'اگر فراموشش کنی، با قفل صفحهٔ گوشی می‌توانی تازه‌اش کنی',
  'forgot it? windows hello lets you set a new one': 'اگر فراموشش کنی، با Windows Hello می‌توانی تازه‌اش کنی',
  'without a screen lock on this phone, a forgotten one can’t be reset': 'این گوشی قفل صفحه ندارد، پس رمز فراموش‌شده برنمی‌گردد',
  'without windows hello on this computer, a forgotten one can’t be reset': 'این کامپیوتر Windows Hello ندارد، پس رمز فراموش‌شده برنمی‌گردد',
  fingerprint: 'اثر انگشت', add: 'افزودن', remove: 'برداشتن', 'use fingerprint': 'با اثر انگشت',
  'add a fingerprint in your phone’s settings first': 'اول در تنظیمات گوشی اثر انگشت ثبت کن',
  'use PIN': 'با رمز عددی', 'use password': 'با گذرواژه',
  lock: 'قفل', unlock: 'باز کردن قفل', 'unlock daybook': 'باز کردن Daybook',

  'set a screen lock on your phone first': 'اول برای گوشی قفل صفحه بگذار',
  'set up windows hello first': 'اول Windows Hello را راه بینداز',
  'your journal is saved only on this computer, with a spare copy in your documents folder, not in an online database or account. if both are deleted, everything is permanently lost.':
    'نوشته‌هایت فقط روی همین کامپیوتر ذخیره می‌شود، با یک نسخهٔ یدک در پوشهٔ Documents، نه در پایگاه دادهٔ آنلاین یا حساب کاربری. اگر هر دو پاک شوند، همه‌چیز برای همیشه از بین می‌رود.',

  // groups in settings
  appearance: 'ظاهر', 'privacy and reminders': 'حریم خصوصی و یادآوری', devices: 'دستگاه‌ها',

  // window
  minimize: 'کوچک کردن', 'maximize or restore': 'بزرگ کردن یا بازگرداندن',
};

export const isFarsi = () => data.lang === 'fa';
// Farsi keeps the app's left-to-right layout unless it is turned around in settings
export const isRtl = () => isFarsi() && !!data.rtl;

// t('day {n} of {total}', { n: 3, total: 365 })
export function t(text, values = {}) {
  const farsi = isFarsi() && FA[text];
  const out = (farsi || text).replace(/\{(\w+)\}/g, (all, name) => (name in values ? num(values[name]) : all));
  // in a left-to-right page a Farsi phrase is fenced off, so its punctuation stays at its own end
  return farsi && !data.rtl ? `\u2067${out}\u2069` : out;
}

// Farsi writes its own digits.
export const num = (value) => (isFarsi() ? String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]) : String(value));

export const locale = () => (isFarsi() ? 'fa-IR-u-ca-gregory' : 'en-US');
