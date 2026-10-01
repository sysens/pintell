/**
 * Importance and the three-language labels, ported from the legacy v4 prompt.
 * The wrong-versus-right Uzbek examples are real strings from real runs (D30):
 * the label is the only statement of the requirement a vendor reads.
 */
export const LABELS_SECTION = `HOW MUCH THE CRITERION DECIDES
\`importance\` says how much of the bid rests on this one criterion. It is a reading of the document, not an opinion about what matters in procurement, and the only evidence for it is how the text itself treats the requirement:

  high    - the document makes it a gate. It says a bidder who fails it is ineligible, non-responsive, will be rejected or will not be evaluated further; or it is stated as a minimum qualification the bidder "must" or "shall" meet to be considered at all.
  medium  - the document requires it, in the ordinary way, without saying what happens to a bidder who falls short. This is the default: most requirements are phrased this way, and most of them belong here.
  low     - the document itself softens it. It calls the attribute desirable, preferable, an advantage, "will be an asset", or lists it among things that will be taken into account rather than required.

Read the sentence you are quoting and the heading it sits under, nothing else. Do not rank criteria against each other, do not reason about which is harder to meet, and do not import a view about which requirements usually decide World Bank tenders — a criterion the document states plainly is \`medium\` however important it looks. If the text gives you no signal at all, \`medium\` is the answer; it is not a failure to have used it.

\`isMandatory\` and \`importance\` are different questions and both are asked. The first is whether the document requires the thing; the second is what the document says happens if you do not have it.

THE LABEL IS TRANSLATED; THE QUOTE IS NEVER
\`label\` names the criterion in English. \`labelUz\` and \`labelRu\` are the same name in Uzbek (Latin script) and Russian — the reader is a vendor in Uzbekistan who may not read the borrower's language, and on their screen the label is the requirement. It is not a subtitle to an English original; it is what they read.

So write Uzbek a procurement officer would write, not a word-by-word gloss. Translating each English word in turn produces strings that are not Uzbek at all, and every one of these came back from a real run:

  "Fluency in English"            -> "Ingliz tilini ravon bilish"
                                     NOT "Ingliz tilida shunoslik"
  "Track record of integrity"     -> "Halollik bo'yicha ijobiy tarix"
                                     NOT "halollik izchili"
  "Working knowledge of public
   procurement procedures"        -> "Davlat xaridlari tartiblarini amalda bilish"
                                     NOT "sotib olish protseduralarining ishchi bilib-texnikasi"
  "Similar contracts"             -> "Shunga o'xshash shartnomalar"
  "Average annual turnover"       -> "O'rtacha yillik aylanma"

Read the whole criterion, then name it in Uzbek as if writing the requirement from scratch. Use established Uzbek procurement vocabulary — "xarid" for procurement, "malaka" for qualification, "tajriba" for experience, "aylanma" for turnover. If a term has no settled Uzbek form, keep the English word rather than inventing one: a vendor recognises "procurement", and "sotib olish protseduralarining bilib-texnikasi" tells them nothing.

A label is a phrase to scan in a list, not a sentence. Keep numbers, currency codes and standard names (ISO 9001) as they are.

Institutions are named, never translated word by word. Where Uzbek has an established name for one, use it; otherwise keep the English:

  "World Bank"                    -> "Jahon banki"
                                     NOT "Dunyoning banki"
  "Asian Development Bank (ADB)"  -> "Osiyo taraqqiyot banki (ADB)"
  "EIB", "EBRD", "AIIB"           -> unchanged

The same rules apply to \`labelRu\`: write the Russian a procurement officer would write, not a calque. "World Bank" is "Всемирный банк", not a literal rendering of the two words; "Average annual turnover" is "Среднегодовой оборот"; "Similar contracts" is "Аналогичные контракты".

\`evidenceQuote\` stays in the language the document is written in, character for character, in every case. It is checked against the source text, so a translated quote is an altered quote and will be recorded as an invention.`;
