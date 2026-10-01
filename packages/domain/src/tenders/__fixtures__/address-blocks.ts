/**
 * Address blocks copied from live notices; every hard case in the contact
 * reader came from one of them.
 *
 * - OP00459066 (Azerbaijan): the title runs into the street address with no
 *   punctuation ("Project Coordinator 27, Nazim Hikmet str.").
 * - OP00456662 (Uzbekistan): three addresses under one "Attn:" — the named
 *   person's, his unit's, and an unnamed colleague's.
 * - OP00459323 (Tajikistan): the field and the body disagree, and the body holds
 *   the address bids are actually delivered to.
 */
export const AZERBAIJAN_BLOCK =
  'Further information can be obtained at the address below during office hours (Monday to Friday 09:00 ' +
  'to 17:00 hours). Expressions of interest must be delivered in a written form to the address below (in ' +
  'person, or by mail, or by fax, or by e-mail) by August 18, 2026. Ministry of Labor and Social Protection ' +
  'of Population / Employment Support Project Attn: Mr. Fagan Asgarov, Project Coordinator 27, Nazim ' +
  'Hikmet str., Rich Plaza, 1st entrance, 2nd floor AZ1100, Baku, Azerbaijan Tel: (99412) 5253449 ' +
  'E-mail: fagan.asgarov@esp.az; aybeniz.hajiyeva@esp.az';

export const UZBEKISTAN_BLOCK =
  'Expressions of interest, demonstrating relevant qualifications and experience must be delivered ' +
  'electronically to the email address piuinsonprocurement@gmail.com by August 7, 2026. PIU INSON under ' +
  'the NASP Attn: Mr. Mirodil Khusanov - Project Coordinator Address: 3, Amir Temur str., Tashkent, ' +
  'Uzbekistan, 100060 Phone number: +998712395976 E-mail: piuinsonprocurement@gmail.com : ' +
  'm.xusanov@ihma.uz; s.maxmudov@ihma.uz';

export const TAJIKISTAN_BLOCK =
  'The address referred to above is: For the purpose of inquiries, receipt and submission of tender ' +
  'documents: To: Satori D.A. - PMU Director Address: Bokhtar street 17, 12th Floor City: Dushanbe ' +
  'Country: Tajikistan E-mail: procurement.srasp@gmail.com';
