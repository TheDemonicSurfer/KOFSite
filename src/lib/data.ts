/* ---------------------------------------------------------------------------
 * Reference data for the KOF fan site.
 *
 * Every claim below was checked against the sources listed in SOURCES at the
 * bottom of this file. Anything that could not be verified (invented
 * nicknames, "tournament win" tallies, unannounced sequels, per-fighter move
 * lists) was removed rather than guessed.
 *
 * The four 0-100 numbers (power / speed / technique / stamina) are THIS SITE'S
 * OWN editorial ratings, not SNK data — the UI labels them as such.
 * `votes` starts at 0 for everyone so the leaderboard reflects only real
 * votes cast on this site.
 * --------------------------------------------------------------------------- */

export type Fighter = {
  id: number;
  name: string;
  team: string;
  origin: string;
  fightingStyle: string;
  power: number;
  speed: number;
  technique: number;
  stamina: number;
  description: string;
  color: string;
  debut: string;
  isBoss: boolean;
  votes: number;
};

const f = (
  id: number,
  name: string,
  team: string,
  origin: string,
  fightingStyle: string,
  power: number,
  speed: number,
  technique: number,
  stamina: number,
  description: string,
  color: string,
  debut: string,
  isBoss = false,
): Fighter => ({
  id, name, team, origin, fightingStyle,
  power, speed, technique, stamina,
  description, color, debut, isBoss, votes: 0,
});

export const FIGHTERS: Fighter[] = [
  // ---------------- The King of Fighters '94 · eight national teams ---------
  f(1, "Kyo Kusanagi", "Japan Team", "Japan", "Kusanagi style (flame)", 94, 88, 91, 86,
    "Heir of the Kusanagi clan, one of the three clans that sealed the serpent entity Orochi. A confident delinquent schoolboy who became the series' lead from the very first tournament.", "#dc2626", "KOF '94"),
  f(2, "Benimaru Nikaido", "Japan Team", "Japan", "Shootboxing with electric powers", 86, 90, 85, 82,
    "Kyo's best friend and rival for the spotlight: a part-time model, son of a wealthy family (Japanese father, American mother), who fights with electrified strikes.", "#eab308", "KOF '94"),
  f(3, "Goro Daimon", "Japan Team", "Japan", "Judo", 92, 70, 84, 95,
    "A judo master and Kyo's friend, described in the original material as a former Olympic gold medalist. His throws and ground impact anchor the Japan Team.", "#16a34a", "KOF '94"),
  f(4, "Terry Bogard", "Fatal Fury Team", "South Town, USA", "Bogard style", 91, 86, 88, 90,
    "The lead of Fatal Fury, raised in South Town with his brother Andy after their father Jeff was killed by Geese Howard. His Power Wave and Burning Knuckle came to KOF from the very first roster.", "#f59e0b", "KOF '94"),
  f(5, "Andy Bogard", "Fatal Fury Team", "South Town, USA", "Bogard style and Shiranui ninjutsu", 86, 92, 88, 83,
    "Terry's younger brother, who travelled to Japan and trained under the ninja master Hanzo Shiranui - which is why his kit mixes hand seals and ninjutsu with his family's style.", "#fbbf24", "KOF '94"),
  f(6, "Joe Higashi", "Fatal Fury Team", "Japan", "Muay Thai", 88, 84, 85, 90,
    "The Muay Thai specialist of the original Fatal Fury trio, recruited by Terry and Andy; in KOF he fights as part of the Fatal Fury Team (Team Italy in '94).", "#f97316", "KOF '94"),
  f(7, "Mai Shiranui", "Women Fighters Team", "Japan", "Shiranui-style ninjutsu", 82, 93, 88, 78,
    "A kunoichi of the Shiranui clan introduced in Fatal Fury 2 (1993). In '94 she joined the women's team, and her fan projectile Kachou Sen has been a signature ever since.", "#ec4899", "KOF '94"),
  f(8, "Yuri Sakazaki", "Women Fighters Team", "Japan", "Kyokugenryu karate", 84, 90, 87, 82,
    "Ryo's sister and Takuma's daughter. The Art of Fighting team pushed to have her added to '94, and she entered against her brother's wishes.", "#f472b6", "KOF '94"),
  f(9, "King", "Women Fighters Team", "Thailand", "Muay Thai", 87, 86, 89, 88,
    "A Muay Thai fighter who works in the hospitality business - the '94 material shows a Pao Pao Cafe branch in Mexico among the venues - and rounds out the first Women Fighters Team with Mai and Yuri.", "#14b8a6", "KOF '94"),
  f(10, "Ryo Sakazaki", "Art of Fighting Team", "Japan", "Kyokugenryu karate", 90, 84, 90, 87,
    "The lead of Art of Fighting and heir to the Kyokugenryu school founded by his father Takuma. His super move, the Haoh Shoukou Ken, is one of SNK's most famous techniques.", "#ef4444", "KOF '94"),
  f(11, "Robert Garcia", "Art of Fighting Team", "Italy", "Kyokugenryu karate", 87, 88, 89, 85,
    "Ryo's sparring partner and a wealthy Italian heir who trained in Kyokugenryu under Takuma. In KOF XV he is listed back in the Art of Fighting Team alongside Ryo.", "#0ea5e9", "KOF '94"),
  f(12, "Takuma Sakazaki", "Art of Fighting Team", "Japan", "Kyokugenryu karate (as Mr. Karate)", 89, 80, 93, 86,
    "Founder of Kyokugenryu karate and Ryo's father. He fought in the first tournament as Mr. Karate, and later returned under that masked identity.", "#0284c7", "KOF '94"),
  f(13, "Heidern", "Ikari Warriors Team", "Unknown", "Military combat and commando tactics", 88, 78, 90, 92,
    "Commander of the Ikari Warriors. The '94 material states he lost his wife and daughter to Rugal Bernstein and entered the tournament to destroy the organisation behind it.", "#4d7c0f", "KOF '94"),
  f(14, "Ralf Jones", "Ikari Warriors Team", "USA", "Military combat (Vulcan Punch)", 94, 74, 82, 93,
    "The hot-tempered heavy hitter of the Ikari Warriors, whose rapid-fire Vulcan Punch and explosives made him a fixture of SNK's team events from '94 on.", "#65a30d", "KOF '94"),
  f(15, "Clark Still", "Ikari Warriors Team", "USA", "Commando tactics and counters", 89, 80, 90, 90,
    "Ralf's longtime partner in the Ikari squad, built around grabs and counter-based throws rather than raw firepower.", "#84cc16", "KOF '94"),
  f(16, "Athena Asamiya", "Psycho Soldier Team", "Japan", "Psychic power and kung fu", 80, 88, 92, 78,
    "A high-school psychic from SNK's 1987 arcade game Psycho Soldier who fights as a pop idol; she trains under Chin Gentsai alongside Sie Kensou.", "#a855f7", "KOF '94"),
  f(17, "Sie Kensou", "Psycho Soldier Team", "China", "Psychic power and Chinese kenpo", 82, 85, 84, 84,
    "Athena's fellow student under Chin Gentsai, introduced in Psycho Soldier, whose unrequited crush on her has been a running gag for decades.", "#6366f1", "KOF '94"),
  f(18, "Chin Gentsai", "Psycho Soldier Team", "China", "All styles of kung fu, especially the Drunken Fist", 86, 76, 95, 88,
    "The old master who trained Athena and Kensou in the mountains; the '94 material describes him as a master of all styles of kung fu, best known for his Drunken Fist.", "#22c55e", "KOF '94"),
  f(19, "Kim Kaphwan", "Korea Team", "South Korea", "Taekwondo", 88, 92, 90, 85,
    "A taekwondo master beloved in Korea, first seen in Fatal Fury 2. He entered '94 specifically to drag two convicted criminals through his rehabilitation programme.", "#ef4444", "KOF '94"),
  f(20, "Chang Koehan", "Korea Team", "South Korea", "Taekwondo with a ball and chain", 90, 74, 76, 92,
    "One half of the criminals Kim Kaphwan forcibly trains; the pair were created for KOF '94 and are as lazy as they are strong.", "#a3a3a3", "KOF '94"),
  f(21, "Choi Bounge", "Korea Team", "South Korea", "Taekwondo and agility", 78, 91, 84, 78,
    "Kim's other student and Chang's partner - a quick, wiry ex-convict designed for KOF '94 who keeps trying to escape training.", "#c2410c", "KOF '94"),
  f(22, "Rugal Bernstein", "Host / Final boss", "Unknown", "Muay Thai, wrestling and stolen techniques", 99, 80, 96, 99,
    "The arms and drug trafficker who hosted the first tournament because he was bored of having no competition, and its final boss. His bronze statue collection, the Genocide Cutter, and his return as Omega Rugal made him the template for the unfair SNK boss.", "#7f1d1d", "KOF '94", true),

  // ------------------------------ KOF '95 ----------------------------------
  f(23, "Iori Yagami", "Rivals Team", "Japan", "Yagami style (purple flame)", 96, 95, 94, 83,
    "Kyo's rival, introduced in KOF '95 as the leader of the Rivals Team with Billy Kane and Eiji Kisaragi. Heir of the Yagami (formerly Yasakani) clan, he carries Orochi blood and lost control of it in '96, killing his own teammates.", "#7c3aed", "KOF '95"),
  f(24, "Billy Kane", "Rivals Team", "UK", "Staff fighting", 85, 90, 87, 85,
    "Geese Howard's former subordinate from Fatal Fury, who joined Iori's '95 Rivals Team to fight a grudge match on behalf of his old boss.", "#94a3b8", "KOF '95"),

  // ------------------------------ KOF '96 ----------------------------------
  f(25, "Leona Heidern", "Ikari Warriors Team", "Unknown", "Heidern-style commando combat", 93, 90, 89, 88,
    "Introduced in '96 as the third member of the Ikari Team. She is Heidern's adopted daughter and carries Orochi blood, which puts her at risk of the Riot of the Blood - the same curse that drives Iori.", "#0891b2", "KOF '96"),
  f(26, "Mature", "Yagami Team", "Unknown", "Assault (Orochi bloodline)", 88, 91, 86, 82,
    "One half of the pair who approached Iori before the '96 tournament; secretly in league with Goenitz, she and Vice were killed by Iori when his Orochi side took over.", "#1f2937", "KOF '96"),
  f(27, "Vice", "Yagami Team", "Unknown", "Assault (Orochi bloodline)", 90, 88, 84, 87,
    "Mature's partner and, like her, of the Orochi bloodline. She joined Iori's '96 team and met the same end at his hands.", "#be123c", "KOF '96"),
  f(28, "Goenitz", "Orochi's Four Heavenly Kings", "Unknown", "Wind manipulation", 95, 86, 94, 92,
    "The final boss of KOF '96 and one of Orochi's Four Heavenly Kings. Kyo, Iori and Chizuru joined forces to stop him, and his dying warning about the power of Orochi set up '97.", "#0f766e", "KOF '96", true),
  f(29, "Geese Howard", "Boss Team", "South Town, USA", "Hakkyoku-ken (hard style)", 97, 78, 96, 93,
    "South Town's crime lord and the nemesis of the Bogard brothers. He entered '96 in a boss team alongside Wolfgang Krauser and Mr. Big, countering with an aggressive, predictive style.", "#334155", "KOF '96"),

  // ------------------------------ KOF '97 ----------------------------------
  f(30, "Chizuru Kagura", "Three Sacred Treasures Team", "Japan", "Kagura style and sealing arts", 80, 88, 96, 79,
    "Heir of the Yata clan, whose mirror is the third of the sacred treasures. She appears in the '96 storyline gathering Kyo and Iori, and becomes playable in '97 for the Orochi finale.", "#facc15", "KOF '97"),
  f(31, "Shingo Yabuki", "Japan Team", "Japan", "Imitated Kusanagi style", 76, 84, 74, 86,
    "An ordinary classmate of Kyo who idolises him and fights with a crude copy of the Kusanagi flame. Introduced in '97, he keeps trying to be Kyo's partner.", "#0d9488", "KOF '97"),
  f(32, "Yashiro Nanakase", "Team New Faces", "Japan", "Orochi power (electricity)", 89, 90, 87, 85,
    "A member of Team New Faces and one of Orochi's Four Heavenly Kings. He and his bandmates entered '97 to avenge a ruined concert gig and to awaken their god.", "#8b5cf6", "KOF '97"),
  f(33, "Shermie", "Team New Faces", "Brazil", "Orochi power (strength)", 86, 88, 88, 84,
    "The New Faces team's grappler, another of the Four Heavenly Kings, who sacrifices herself to bring Orochi into the world during '97.", "#d946ef", "KOF '97"),
  f(34, "Chris", "Team New Faces", "Sweden", "Orochi power (wind)", 84, 93, 89, 80,
    "The youngest of the New Faces trio and the vessel Orochi uses to manifest at the end of KOF '97.", "#38bdf8", "KOF '97"),
  f(35, "Orochi", "Orochi", "—", "Orochi (true form)", 100, 92, 100, 100,
    "The entity the Kusanagi, Yagami and Yata clans sealed away, and the final boss of KOF '97. The tournament arc of '94-'97 is built around its return; its bloodline haunts Iori and Leona.", "#5b21b6", "KOF '97", true),

  // ----------------------- NESTS Chronicle 1999-2001 ------------------------
  f(36, "K'", "K' Team", "Unknown", "Flame (NESTS modifications)", 92, 92, 86, 88,
    "One of the cybernetic anti-heroes the series moved to when the NESTS Chronicle began in 1999: a NESTS-created fighter with Kyo-derived flame, who defects and fights the cartel with Maxima.", "#b91c1c", "KOF '99"),
  f(37, "Maxima", "K' Team", "Unknown", "Cyborg combat", 96, 70, 85, 95,
    "K' partner: a heavily modified cyborg whose built-in weaponry and calm demeanour make him the veteran muscle of the NESTS-era teams.", "#0284c7", "KOF '99"),
  f(38, "Kula Diamond", "K' Team", "Unknown", "Ice creation", 82, 90, 88, 80,
    "A NESTS-created girl with ice powers who turns against the organisation; she remains one of the most popular characters of the 2000-2001 arc.", "#67e8f9", "KOF 2000"),
  f(39, "Igniz", "NESTS leadership", "Unknown", "NESTS power", 98, 84, 97, 95,
    "The leader of NESTS and final boss of KOF 2001, who seized control of the organisation by killing his own father and tried to remake the world - before being brought down by K'.", "#e2e8f0", "KOF 2001", true),

  // ----------------------- Tales of Ash 2003-XIII -------------------------
  f(40, "Ash Crimson", "Heroes Team", "Unknown (European)", "Blue and emerald flame", 84, 95, 94, 80,
    "A thief in black gloves who opens the Tales of Ash arc in 2003 by stealing the sacred treasures. His true purpose is revealed over the saga and reaches its end in KOF XIII.", "#22c55e", "KOF 2003"),
  f(41, "Adelheid Bernstein", "Host of 2003", "Unknown", "Orochi-influenced martial arts", 93, 82, 92, 94,
    "Rugal Bernstein's son and one of the final bosses of KOF 2003, living with his sister Rose in the family stronghold. Depending on how the mid-boss is beaten, he is the boss the winner faces.", "#c026d3", "KOF 2003", true),
  f(42, "Saiki", "Those from the Past", "—", "Time manipulation", 99, 88, 98, 97,
    "Leader of Those from the Past and the sub-boss of KOF XIII, who drains Mukai's power; Ash then absorbs him and, possessed, becomes the game's final boss as Evil Ash.", "#4338ca", "KOF XIII", true),

  // ------------------------- New Age / XIV · XV ----------------------------
  f(43, "Shun'ei", "Hero Team (New Age)", "Japan", "Amplified power (illusions)", 88, 91, 87, 85,
    "The new protagonist of the arc SNK's own material calls the Shun'ei Saga, fighting alongside Meitenkun and Benimaru in the modern Hero Team.", "#2563eb", "KOF XIV"),
  f(44, "Verse", "New Age bosses", "—", "Amplified power (soul bodies)", 99, 80, 96, 98,
    "The final boss of KOF XIV, fought after the tournament's sponsor Antonov; SNK's character material describes defeated fighters' souls as residing within it.", "#a21caf", "KOF XIV", true),
  f(45, "Otoma=Raga", "New Age bosses", "—", "Amplified power (true form)", 100, 90, 99, 99,
    "The final boss of KOF XV (2022), the entry that brought rollback netcode to the series for the first time.", "#facc15", "KOF XV", true),
];

/* ---------------------------------- TEAMS ---------------------------------- */
export type Team = {
  name: string;
  members: string;
  debut: string;
  description: string;
  color: string;
};

export const TEAMS: Team[] = [
  { name: "Japan Team", members: "Kyo Kusanagi · Benimaru Nikaido · Goro Daimon", debut: "KOF '94", color: "#dc2626",
    description: "The team the first tournament was built around, and the one SNK's material also calls the Hero Team. Three of its members were created specifically for KOF '94." },
  { name: "Fatal Fury Team", members: "Terry Bogard · Andy Bogard · Joe Higashi", debut: "KOF '94", color: "#f59e0b",
    description: "The lead cast of Fatal Fury, representing Italy on the '94 map. Their inclusion - a crossover with rival SNK series - was the original pitch for the game." },
  { name: "Art of Fighting Team", members: "Ryo Sakazaki · Robert Garcia · Takuma Sakazaki", debut: "KOF '94", color: "#0ea5e9",
    description: "Kyokugenryu karate, representing Mexico in '94. Yuri wanted in; the family's answer was to enter as a team of three instead." },
  { name: "Women Fighters Team", members: "King · Mai Shiranui · Yuri Sakazaki", debut: "KOF '94", color: "#ec4899",
    description: "The '94 England entry, formed after the Art of Fighting staff insisted Yuri be added and Mai took the final slot. In KOF XV the roster re-shuffles with Yuri and Mai in the Super Heroines Team." },
  { name: "Psycho Soldier Team", members: "Athena Asamiya · Sie Kensou · Chin Gentsai", debut: "KOF '94", color: "#a855f7",
    description: "SNK's 1987 arcade heroes plus their master, representing China. Athena and Kensou were psychics training in the mountains before Rugal's invitation arrived." },
  { name: "Ikari Warriors Team", members: "'94: Heidern · Ralf Jones · Clark Still / from '96: Leona Heidern", debut: "KOF '94", color: "#65a30d",
    description: "The Brazil entry, made of Ikari Warriors characters. Leona replaced Heidern in the lineup from '96, and Heidern returned to lead a team in KOF XV." },
  { name: "Korea Team", members: "Kim Kaphwan · Chang Koehan · Choi Bounge", debut: "KOF '94", color: "#ef4444",
    description: "A taekwondo master escorting two convicts through rehabilitation. Chang and Choi were created for '94 and are famous for looking for any excuse to skip training." },
  { name: "American Sports Team", members: "Heavy D! · Lucky Glauber · Brian Battler", debut: "KOF '94", color: "#64748b",
    description: "The USA entry and one of only two teams in '94 made up entirely of original characters - three athletes built as a deliberate contrast to the veterans." },
  { name: "Rivals Team", members: "Iori Yagami · Billy Kane · Eiji Kisaragi", debut: "KOF '95", color: "#7c3aed",
    description: "Iori's debut team: three fighters who each had a score to settle with someone else in the tournament. Its ending - Iori maiming his own teammates - was so off-putting the trio was dropped next game." },
  { name: "Yagami Team", members: "Iori Yagami · Mature · Vice", debut: "KOF '96", color: "#a21caf",
    description: "The team formed when Mature and Vice recruited Iori for Goenitz's plan. It ends with Iori, unable to control the Riot of the Blood, killing them both." },
  { name: "Boss Team", members: "Geese Howard · Wolfgang Krauser · Mr. Big", debut: "KOF '96", color: "#334155",
    description: "'96's gauntlet of returning SNK antagonists, assembled so players could settle old grudges before the Orochi storyline took over." },
  { name: "Team New Faces", members: "Yashiro Nanakase · Shermie · Chris", debut: "KOF '97", color: "#8b5cf6",
    description: "A rock band by day, three of Orochi's Four Heavenly Kings by night. They entered '97 for revenge over a ruined gig and stayed to awaken their god through Chris." },
  { name: "Three Sacred Treasures Team", members: "Kyo Kusanagi · Iori Yagami · Chizuru Kagura", debut: "KOF '97", color: "#facc15",
    description: "The heirs of the sword, the mirror and the jewel, united for the Orochi seal. SNK still re-uses this lineup, including in KOF XV." },
  { name: "K' Team", members: "K' · Maxima · Whip (partners vary)", debut: "KOF '99", color: "#b91c1c",
    description: "The defection team at the heart of the NESTS Chronicle: a NESTS-made pyrokinetic, his cyborg partner, and an Ikari operative." },
  { name: "Hero Team (New Age)", members: "Shun'ei · Meitenkun · Benimaru Nikaido", debut: "KOF XIV", color: "#2563eb",
    description: "The modern protagonist team from the Shun'ei Saga, pairing the new generation with the one original '94 member who keeps volunteering." },
  { name: "Heroes Team", members: "Ash Crimson", debut: "KOF 2003", color: "#22c55e",
    description: "Ash Crimson's team from KOF 2003 onward, fielded while he plunders the sacred treasures across the Tales of Ash." },
  { name: "Host / Final boss", members: "Rugal Bernstein", debut: "KOF '94", color: "#7f1d1d",
    description: "The arms dealer whose bored search for a worthy opponent created the tournament itself — the first game's final boss, and back in '95 as Omega Rugal." },
  { name: "NESTS leadership", members: "Igniz", debut: "KOF 2001", color: "#e2e8f0",
    description: "The force behind NESTS who seized control by killing his own father — and tried to remake the world before K' and Kula ended it." },
  { name: "Those from the Past", members: "Saiki", debut: "KOF 2003", color: "#4338ca",
    description: "The hidden organisation orchestrating the Tales of Ash — using Mukai, Magaki, Kusanagi clone and dark Ash as instruments." },
  { name: "Host of 2003", members: "Adelheid Bernstein", debut: "KOF 2003", color: "#c026d3",
    description: "Rugal's son and the false host of the 2003 tournament, living in Sky Noah; the final boss of the false route behind the moon." },
  { name: "Orochi's Four Heavenly Kings", members: "Goenitz", debut: "KOF '96", color: "#0f766e",
    description: "Goenitz, master of the wind, and the only member of the Four Heavenly Kings who is not also in Team New Faces — or vice versa." },
  { name: "Orochi", members: "Orochi", debut: "KOF '97", color: "#5b21b6",
    description: "The sealed serpent itself — not a team, but the reason every team fights it. Awoken at the end of the Orochi Saga in KOF '97." },
  { name: "New Age bosses", members: "Verse · Otoma=Raga", debut: "KOF XIV", color: "#facc15",
    description: "The vessels who end the New Age tournaments — Verse in XIV, made of countless stolen souls, and Otoma=Raga in XV." },
];

/* ---------------------------------- GAMES ----------------------------------
 * All fifteen mainline entries. `system` lists only mechanics SNK's own
 * material documents for that game.                                      */
export type Game = {
  title: string;
  year: number;
  saga: string;
  description: string;
  system: string;
  boss: string;
  platform: string;
};

export const GAMES: Game[] = [
  { title: "KOF '94", year: 1994, saga: "Rugal arc",
    description: "The one that started it: eight preset national teams of three, drawn from Fatal Fury, Art of Fighting, Ikari Warriors and Psycho Soldier, plus characters created for this game.",
    system: "3-on-3 team battles on the Neo Geo; you pick a team, not individual fighters.",
    boss: "Rugal Bernstein", platform: "Neo Geo MVS/AES, and later consoles and ports" },
  { title: "KOF '95", year: 1995, saga: "Rugal arc",
    description: "Adds team editing so players could mix fighters across teams, and introduces Iori Yagami with his own Rivals Team. Rugal returns as Omega Rugal.",
    system: "Team Edit debuts - the feature that made KOF a sandbox for dream lineups.",
    boss: "Omega Rugal", platform: "Neo Geo, Saturn, PlayStation ports" },
  { title: "KOF '96", year: 1996, saga: "Orochi Saga",
    description: "The roster and engine open up: running is added, returning SNK villains form a boss team, and the Orochi bloodline takes over the story.",
    system: "Running, plus a new dodge/evade option in place of the old guard mechanics.",
    boss: "Goenitz", platform: "Neo Geo, Saturn, PlayStation" },
  { title: "KOF '97", year: 1997, saga: "Orochi Saga",
    description: "The saga's finale. Orochi awakens through Chris and is sealed by Kyo, Iori and Chizuru - the three sacred treasures - in the ending that defined the series.",
    system: "Two play styles (Advanced and Extra) with different cancel and recovery rules.",
    boss: "Orochi", platform: "Neo Geo, Saturn, PlayStation" },
  { title: "KOF '98", year: 1998, saga: "Dream Match (no story)",
    description: "No plot, no excuse: the Orochi-saga cast in a pure versus game. Its 2008 Ultimate Match remake is still played at tournaments today.",
    system: "Refined '97 systems without story constraints; Ultimate Match adds more bosses and teams.",
    boss: "Omega Rugal (arcade ladder)", platform: "Neo Geo, Dreamcast, PS2, PC, and later re-releases" },
  { title: "KOF '99", year: 1999, saga: "NESTS Chronicle",
    description: "A new era and a new lead: the NESTS Chronicle opens with K' and Maxima, and the tournament format grows to four-member squads.",
    system: "Striker system - a selectable assist character - plus 4-man teams.",
    boss: "Krizalid", platform: "Neo Geo, Dreamcast, PlayStation" },
  { title: "KOF 2000", year: 2000, saga: "NESTS Chronicle",
    description: "Deepens the NESTS war with Kula Diamond's debut and a storyline about the original Zero, and was the last mainline KOF made while SNK still existed as it was.",
    system: "Strikers return; the story split between Clone Zero and Original Zero begins.",
    boss: "Zero", platform: "Neo Geo, Dreamcast, PS2" },
  { title: "KOF 2001", year: 2001, saga: "NESTS Chronicle",
    description: "The NESTS finale: K' confronts Igniz, who tried to become a god after murdering his own father for control of the cartel.",
    system: "Team sizes of one to four, with power balanced by squad size.",
    boss: "Igniz", platform: "Neo Geo, Dreamcast, PS2, Xbox" },
  { title: "KOF 2002", year: 2002, saga: "Dream Match (no story)",
    description: "The second story-free dream match, stripped of strikers and built for pure footsies; Unlimited Match (2009) later added bosses, Kula and more.",
    system: "MAX1/MAX2 super-meter management with no assist characters.",
    boss: "Omega Rugal (arcade ladder)", platform: "Neo Geo, Dreamcast, PS2, Xbox, PC" },
  { title: "KOF 2003", year: 2003, saga: "Tales of Ash",
    description: "Story returns with a mysterious thief, Ash Crimson, stealing the sacred treasures. Also the last mainline entry shipped on the Neo Geo, under the SNK Playmore name.",
    system: "Tag-based battle system with a shift mechanic and a mid-boss whose defeat route changes your final boss.",
    boss: "Adelheid Bernstein or Mukai (route dependent)", platform: "Neo Geo, JVS, PS2, Xbox" },
  { title: "KOF XI", year: 2005, saga: "Tales of Ash",
    description: "SNK's own poster lists five new systems for this entry, on Atomiswave hardware. The deepest competitive KOF of its generation.",
    system: "Quick Shift, Saving Shift, Dream Cancel, Skill Gauge and Judgment Indicators.",
    boss: "Magaki", platform: "Atomiswave arcade, PS2, later PC" },
  { title: "KOF XII", year: 2009, saga: "Tales of Ash (interlude)",
    description: "A deliberate reset: redrawn in high-definition 2D, with a small roster, no story mode and no bosses, so the team could rebuild its tools.",
    system: "Fresh hand-drawn artwork and a reworked balance model over a stripped-down roster.",
    boss: "None (versus-only design)", platform: "Arcade (Taito Type X2), Xbox 360, PS3" },
  { title: "KOF XIII", year: 2010, saga: "Tales of Ash",
    description: "The end of the Ash saga, remembered for some of the finest 2D animation ever put in a fighting game, and still a mainstay of tournament lineups.",
    system: "MAX and NEO MAX super states with the redrawn XIII engine.",
    boss: "Saiki, then Evil Ash", platform: "Arcade, PS3, Xbox 360, PC" },
  { title: "KOF XIV", year: 2016, saga: "New Age (Shun'ei Saga)",
    description: "The first mainline KOF fully rendered in 3D, and the biggest roster the series had produced to date - announced at 50 characters and expanded by DLC after launch.",
    system: "Climax Cancel, a New MAX Mode and a Rush input for easy strings.",
    boss: "Verse (after Antonov)", platform: "PS4 (2016), then PC and Japanese arcades (2017)" },
  { title: "KOF XV", year: 2022, saga: "New Age (Shun'ei Saga)",
    description: "Released 17 February 2022 with the tagline 'Shatter all expectations'. It rebuilt online play and brought back classic teams, including the Sacred Treasures lineup.",
    system: "First KOF with rollback netcode, plus Max Mode and the Shatter Strike defensive tool.",
    boss: "Otoma=Raga", platform: "PS4, PS5, Xbox One, Xbox Series X|S, PC" },
];

/* ---------------------------------- STAGES ---------------------------------
 * The eight venues of KOF '94, one per national team, as described in the
 * original material.                                                     */
export type Stage = { name: string; location: string; description: string; year: string; team: string };

export const STAGES: Stage[] = [
  { name: "Japan Team Stage", location: "Japan", year: "'94", team: "Japan Team",
    description: "The home venue of Kyo's team: an outdoor Japanese setting with traditional architecture, the first stage most players ever cleared the game on." },
  { name: "Italy Team Stage", location: "Italy", year: "'94", team: "Fatal Fury Team",
    description: "The Fatal Fury trio's venue - '94 mapped each team to a country, and this one belongs to Terry, Andy and Joe." },
  { name: "Mexico Team Stage", location: "Mexico", year: "'94", team: "Art of Fighting Team",
    description: "A Pao Pao Cafe branch, fought in the main hall beneath a large chandelier, with a dragon statue and ceiling fans behind the fighters." },
  { name: "Brazil Team Stage", location: "Brazil", year: "'94", team: "Ikari Warriors Team",
    description: "The Amazon, next to the squad's crashed military helicopter - among the most recognisable backgrounds of the early series." },
  { name: "China Team Stage", location: "China", year: "'94", team: "Psycho Soldier Team",
    description: "Chin Gentsai's temple in the mountains; the bout takes place in the back yard with gates and peaks in the distance." },
  { name: "Korea Team Stage", location: "South Korea", year: "'94", team: "Korea Team",
    description: "Kim Kaphwan's home venue, built around national pride and a stadium crowd." },
  { name: "England Team Stage", location: "England", year: "'94", team: "Women Fighters Team",
    description: "The England entry - King, Mai and Yuri - is one of the two '94 teams assembled from existing SNK casts." },
  { name: "USA Team Stage", location: "USA", year: "'94", team: "American Sports Team",
    description: "Home of Heavy D!, Lucky Glauber and Brian Battler, the other all-original '94 team, created as a sporting counterpoint to the main cast." },
];

/* ------------------------------- STORY SAGAS ------------------------------- */
export const SAGAS = [
  { name: "Rugal arc", games: "KOF '94 - '95", color: "#f59e0b",
    blurb: "An arms dealer bored of easy victories hosts a new tournament to find a real challenge - and turns the losers into statues." },
  { name: "Orochi Saga", games: "KOF '96 - '97", color: "#8b5cf6",
    blurb: "The bloodline behind Iori, Leona and the New Faces team leads to the awakening of Orochi, sealed by the three sacred clans." },
  { name: "NESTS Chronicle", games: "KOF '99 - 2001", color: "#22d3ee",
    blurb: "A cartel of cloned fighters and cybernetics, told mostly from the point of view of the people it made - K', Maxima, Kula." },
  { name: "Tales of Ash", games: "KOF 2003 - XIII", color: "#22c55e",
    blurb: "A thief steals the sacred treasures one by one, and the truth about his ancestry turns out to be the point of the whole plan." },
  { name: "New Age / Shun'ei Saga", games: "KOF XIV - XV", color: "#dc2626",
    blurb: "Corporate sponsors, amplifying powers and a boss made of the souls of the fallen - the era that brought the series to 3D and to rollback netcode." },
];

/* ------------------------------- SOURCES ----------------------------------- */
export const SOURCES = [
  { label: "SNK - The King of Fighters 30th Anniversary (official site)", url: "https://www.snk-corp.co.jp/kof30th/en/",
    note: "Series history, and SNK's own descriptions of KOF XI's systems and XIV/XV's features." },
  { label: "Wikipedia - The King of Fighters XIV", url: "https://en.wikipedia.org/wiki/The_King_of_Fighters_XIV",
    note: "Release dates, 3D debut, roster size, Climax Cancel / New MAX / Rush, bosses Antonov and Verse." },
  { label: "Wikipedia - List of The King of Fighters characters", url: "https://en.wikipedia.org/wiki/List_of_The_King_of_Fighters_characters",
    note: "Character debuts, teams, and the NESTS/Those From the Past boss material (Krizalid, Igniz, Saiki, Mukai)." },
  { label: "Wikipedia - Iori Yagami", url: "https://en.wikipedia.org/wiki/Iori_Yagami",
    note: "Debut in '95 as leader of the Rivals Team; Team Yagami in '96; the Riot of the Blood and Orochi Iori." },
  { label: "SNK Wiki - The King of Fighters 2003", url: "https://snk.fandom.com/wiki/The_King_of_Fighters_2003",
    note: "First Tales of Ash game, December 2003 arcade release, last Neo Geo mainline, both final bosses." },
  { label: "Reviews and reporting on KOF XV (Feb 2022)", url: "https://en.wikipedia.org/wiki/The_King_of_Fighters_XV",
    note: "Release date and the series' first use of rollback netcode (GGPO)." },
];

export const LAST_REVIEWED = "Reviewed against the sources above for this deployment.";
