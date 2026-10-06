import type { LocaleMessages } from '../../types.js';
import type { companyCollectionsEn, profileSectionsEn } from './sections.en.js';

export const profileSectionsUz = {
  sections: {
    legend:
      'Majburiy: koʻp tekshiruvlar shunga tayanadi. Tavsiya etiladi: tekshiruvlarni sezilarli aniqroq qiladi. Keyinroq: qoʻshimcha foyda.',
    hint: {
      legal:
        'Firma kimligi, roʻyxatlarda uchrashi mumkin boʻlgan barcha yozilishlari bilan: muvofiqlik qoidalari va banklarning qora roʻyxatlari bilan solishtiriladi.',
      registrations:
        'Roʻyxatdan oʻtgan bank va davlat portallaringiz hamda har birini oxirgi marta qachon tekshirganingiz.',
      financials:
        'Har bir moliyaviy yil boʻyicha aylanma va boshqa koʻrsatkichlar, hisobotlaringiz valyutasida: Pintell ularni oʻzi konvertatsiya qiladi.',
      projects:
        'Eng muhim boʻlim: deyarli har bir mezon bitta loyiha yozuvi bilan tekshiriladi — soha, rol, qiymat, davr va moliyalashtiruvchi.',
      staff:
        'Faqat sonlar, qaysi sanaga toʻgʻri kelishi bilan: shortlist bosqichida ismlar va rezyumelar kerak emas.',
      certificates:
        'Sifat, ekologiya va xavfsizlik menejmenti tizimlari, amal qilish muddati bilan.',
      integrity:
        'Firmaning oʻz deklaratsiyasi. Banklarning qora roʻyxatlari bilan solishtirishni Pintell oʻzi bajaradi.',
      languages: 'Firmangiz ishlaydigan va hujjat topshiradigan tillar.',
      other: 'Baʼzi tenderlar soʻraydigan qoʻshimcha maʼlumotlar.',
    },
  },
  scalarHint: {
    former_names:
      'Har bir qatorga bitta nom: eski loyihalar koʻpincha oldingi nom bilan yozilgan boʻladi.',
    name_aliases: 'Har bir qatorga bittadan: nomning qisqartmalari va boshqa yozilishlari.',
    country_of_incorporation: 'Firma yuridik jihatdan tashkil etilgan mamlakat.',
    state_share_pct: 'Faqat davlat yoki aralash mulkdagi kompaniya uchun.',
    bid_security:
      'Bitta tender uchun taqdim eta oladigan eng katta taklif taʼminoti (bank kafolati yoki garov). Bundan kattasini talab qiluvchi tenderlarda bu talab bajarilmagan deb koʻrsatiladi.',
    fiscal_year_end: 'Oy va kun, masalan 12-31.',
    staff_as_of: 'Xodimlar soni qaysi sanaga toʻgʻri keladi.',
    declaration_signed_by_role: 'Faqat imzolovchining lavozimi, masalan: Direktor.',
  },
} satisfies LocaleMessages<typeof profileSectionsEn>;

export const companyCollectionsUz = {
  contracts: {
    title: 'Loyihalar',
    hint: 'Soʻnggi 10–15 yildagi barcha XMI tomonidan moliyalashtirilgan va yirik loyihalar, har biri alohida yozuv. Konsalting shartnomasi qiymati va loyihaning umumiy qiymatini alohida kiriting: tenderlar ulardan birini soʻraydi.',
  },
  turnover: {
    title: 'Yillik aylanma',
    hint: 'Har bir moliyaviy yil uchun bitta qator, imkon boʻlsa soʻnggi oʻn yil, hisobot valyutasida.',
  },
  registrations: {
    title: 'Roʻyxatdan oʻtishlar',
    hint: 'Har bir portal uchun bitta qator. ADB qiziqish bildirishni faqat CMS orqali qabul qiladi.',
  },
  staff: {
    title: 'Mutaxassislik boʻyicha xodimlar',
    hint: 'Firmada har bir mutaxassislik boʻyicha nechta mutaxassis ishlaydi.',
  },
  experts: {
    title: 'Asosiy mutaxassislar',
    hint: 'Asosiy lavozimlarga taklif qila oladigan xodimlaringiz.',
  },
  certificates: {
    title: 'Sertifikatlar',
    hint: 'Tashkilotda mavjud sifat, ekologik va kasbiy sertifikatlar.',
  },
  equipment: {
    title: 'Uskunalar',
    hint: 'Oʻzingizga tegishli yoki ijaraga olishingiz mumkin boʻlgan texnika va uskunalar.',
  },
  conflict_sources: {
    title: 'Ehtimoliy manfaatlar toʻqnashuvi',
    hint: 'Texnik topshiriq, texnik-iqtisodiy asoslash, loyiha yoki tender hujjatlarini siz tayyorlagan yoki shu buyurtmachiga boshqa rolda xizmat qilayotgan loyihalar: shu loyihaning keyingi tenderi siz uchun yopiq boʻlishi mumkin.',
  },
} satisfies LocaleMessages<typeof companyCollectionsEn>;
