/**
 * Real source text, in canonical form (the caller canonicalises; this package
 * never does). Carried over from the legacy L1/L2/L3 tests.
 */

/**
 * OP00444306 (Kyrgyz Republic, REOI for the Uzgen New Museum design). L1 reads
 * nothing from it and is right not to: "at least 3 years of experience in
 * museum and cultural heritage projects" is the gap L2 exists to fill.
 */
export const IRREGULAR_NOTICE =
  'The Agency hereby invites eligible consulting firms ("Consultants") to express interest in providing these services. ' +
  'The following minimum requirements shall be met by an interested Consulting Firm to be shortlisted: ' +
  'The Consultant (firm or consortium) must have at least 3 years of experience in museum and cultural heritage projects, including scientific concept development, exhibition design, interior design, and visitor interpretation. ' +
  'Experience in projects funded or supervised by international organizations (e.g., World Bank, UNESCO, EU) is desirable. ' +
  'Expressions of Interest must be submitted in written form to the address below no later than 12:00 (local time) on May 28, 2026.';

export const YEARS_QUOTE =
  'The Consultant (firm or consortium) must have at least 3 years of experience in museum and cultural heritage projects, including scientific concept development, exhibition design, interior design, and visitor interpretation.';

/** OP00456288's qualification paragraphs, which L1 reads on its own. */
export const REAL_NOTICE =
  "The Bidders' qualification requirements include: The qualification requirements for bidders, including General Experience, Specific Experience, Financial Capabilities, and other requirements set out in Section III of the RFB, shall apply. " +
  'Specific Experience: Participation as a contractor, joint venture member, management contractor, or subcontractor, in at least two (2) contracts each with a value of at least USD 22,400,000.00 (Twenty-two million and four hundred thousand United States Dollars) or one (1) contract with a value of at least USD 42,000,000.00 within the last ten (10) years (2016-2025), that have been successfully and substantially completed and that are similar to the proposed Plant and Installation Services. ' +
  'Minimum average annual turnover of USD 28,000,000.00 (twenty-eight million United States Dollars), calculated as total certified payments received for contracts in progress and/or completed within past three years (2023-2025), divided by three. ' +
  'Access to, or availability of, financial resources such as liquid assets, unencumbered real assets, lines of credit, and other financial means to meet: (i) the following cash-flow requirement: USD 5,600,000.00. ' +
  'All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two hundred and eighty thousand United States Dollars).';

export const TURNOVER_QUOTE =
  'Minimum average annual turnover of USD 28,000,000.00 (twenty-eight million United States Dollars), calculated as total certified payments received for contracts in progress and/or completed within past three years (2023-2025), divided by three.';

/** The two paragraphs L1 reads completely: nothing is left for L2. */
export const FULLY_READ_NOTICE =
  'Minimum average annual turnover of USD 28,000,000.00 (twenty-eight million United States Dollars), calculated as total certified payments received for contracts in progress and/or completed within past three years. ' +
  'All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two hundred and eighty thousand United States Dollars).';

/** An announcement: background and an address, no condition on a bidder. */
export const ANNOUNCEMENT =
  'The Government of the Kyrgyz Republic has received funding from the World Bank for the Regional Economic Development Project and intends to use part of the proceeds for consulting services. ' +
  'Further information can be provided at the address below during business hours (9:00 am - 6:00 pm) Monday through Friday.';

/**
 * Section G of the Rogun HPP Environmental and Social Consultant TOR, as the
 * PDF parser left it: bullets as "- ", no full stop before them.
 */
export const QUALIFICATION_SECTION =
  'G. Experience and Qualification Requirements 1. The Consultant should have the following qualifications: - University degree (higher education) in environmental engineering , or environmental sciences, or social sciences, or other relevant technical field. Specialization in environmental and/or social safeguards or occupational health and safety would be an advantage. - At least five (5) years of experience in preparing and leading the preparation of E&S documents for large infrastructure projects, including dams and hydropower that meet the requirements of the World Bank. - At least five (5) years of experience in the preparation and implementation of environmental management and mitigation plans for mid-size and large hydropower projects, including work related to biodiversity conservation and dam safety. - Good knowledge of environmental legislation of the Republic of Tajikistan; - Fluency in verbal and written English, Russian, and Tajik languages.';

/** Background from the same document: states no condition, so it must cost nothing. */
export const BACKGROUND =
  '6. Vakhsh Cascade. The main rivers in Tajikistan are classified as transboundary. Several of those rivers cross the boundaries of two countries and some others the boundaries of four countries. During the Soviet period, water resources were shared among the five Central Asia republics based on plans for water resources development in the Amu Darya and Syr Darya river basins. With the establishment of the Interstate Commission for Water Coordination in 1992, the newly independent states prepared a regional water strategy, but continued to respect existing principles until the adoption of a new water-sharing agreement. The new agreement was signed by the Heads of the five states in 1996. The agreement included the construction of the Kambarata 1 project in Kyrgyz Republic and the Rogun project in Tajikistan.';

/** One bullet, copied exactly: what a well-behaved model quotes. */
export const REAL_QUOTE =
  '- At least five (5) years of experience in the preparation and implementation of environmental management and mitigation plans for mid-size and large hydropower projects, including work related to biodiversity conservation and dam safety.';

/** A Russian TOR fragment: an English-only prefilter selected nothing for 19 of 20 of these. */
export const RUSSIAN_TOR =
  'ТЕХНИЧЕСКОЕ ЗАДАНИЕ. Квалификационные требования к консультанту. Консультант должен иметь высшее образование в области экономики и опыт работы не менее пяти лет по аналогичным проектам, а также сертификат международной ассоциации аудиторов. ';
