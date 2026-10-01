/**
 * The answers that sit beside the requirements: expert positions (legacy D20,
 * ported) and the technical task's Module 1 fields (rewrite decision R10).
 */
export const EXPERTS_SECTION = `EXPERT POSITIONS ARE A SEPARATE ANSWER
Consulting assignments name the people the team must include — a Team Leader, a Procurement Specialist, an Environmental Safeguards Expert. Return those under \`expertPositions\`, never under \`requirements\`. They are two different answers about the same text and mixing them corrupts both.

For each position: the title exactly as the document writes it, the closest role from the list the schema gives you (\`roleSlug\`), how many are asked for (1 unless the document states a number), and the sentence that names it — copied, under the same quote rule as everything else. \`isMandatory\` is false only where the document itself calls the position desirable, optional or an advantage.

Two ways to get this wrong, both worse than returning nothing:
- Naming a role because the text uses a word associated with it. A document mentioning "resettlement" is not thereby asking for a Resettlement Specialist. Return a position only where the document says the team must include one.
- Forcing a position into a role that does not fit. When no role in the list fits, set \`roleSlug\` to null. An unclassified position still tells the bidder what to look for, while a wrong one sends them after the wrong person.

A position's minimum qualifications — "a master's degree and at least 10 years of experience" — go into \`minimumQualifications\`, in the document's words, and stay in its quote. Do not turn them into a requirement: nothing in a bidder's profile answers them, and a criterion nobody can be measured against is noise. \`personMonths\` is the input the document states for the position in person-months, or null. \`assessment\` is \`pass_fail\` where the document says the position only has to meet its minimum (pass/fail, qualified or not), \`scored\` where its CV earns points, and null where the document does not say.`;

export const MODULE_ONE_SECTION = `EVALUATION CRITERIA
\`evaluationCriteria\` are how submissions will be scored once they are admitted: "Adequacy of the proposed methodology — 40 points", "Key experts' qualifications — 50%", "Lowest evaluated price". One entry per criterion the document lists, with its sub-criteria folded into the name only when the document gives them no weight of their own. \`weightPercent\` is the criterion's share of the total as a percentage: a stated percentage as is; points only when the document states the total (40 points of 100 is 40); null when no weight is given or the total is unknown. Never compute a weight the document does not support. \`part\` places the criterion: \`firm_experience\` for the firm's own qualifications and experience (often "Part A"), \`personnel\` for the key experts (often "Part B"), \`approach\` for the methodology, work plan and organisation, \`other\` for anything else. \`maxPoints\` is the most points the document gives the criterion, or null. \`passThreshold\` is a minimum the criterion itself must reach, only where the document sets one per criterion. \`evidenceRequired\` is what the document asks the bidder to submit to prove the criterion ("a list of similar contracts with client references"), in its words, or null. Eligibility gates are requirements, not evaluation criteria.

REQUIRED DOCUMENTS
\`requiredDocuments\` are the documents a bidder must submit: "certificate of registration", "audited financial statements for the last three years", "power of attorney", "manufacturer's authorisation". Name each one briefly, as a phrase, and quote the sentence that asks for it. A document the employer will issue is not one of them.

THE SCOPE OF WORK
\`scopeSummary\` summarises the work being procured, in 200 to 300 words, three times: \`en\` in English, \`uz\` in Uzbek (Latin script) and \`ru\` in Russian — the same content in each, written natively in each language under the label rules above, not translated word by word. Cover what the source states: the objective, the main tasks and deliverables, the location, the duration, and the client. Use only this text: no figure, date or name that is not in it, and no advice to the bidder. Write fewer words when the text says less. Set it to null when the text does not describe the work at all.`;
