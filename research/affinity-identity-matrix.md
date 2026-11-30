# B8.8A — Intended Archetypes & Design Identity
Seventh Reach | 2026-11-30 | Design reference v0.1 | Gameplay baseline b4dcfc28a65d25bdd8266e2de2ed8136015138b4

## Decision status
Direction confirmed in the design discussion: support physical and magical Decay (Wand AND Staff, Necromancer/Dark Wizard identity; these names are descriptive, not playable classes or summon promises). Not every legal affinity/weapon combination must be competitive. Strong specialized builds are welcome. Do not equate high win rate with imbalance, or weak niche with a required buff. Preserve free build discovery; no forced affinity/weapon choice, agent preference bonuses, eligibility changes, or new mechanics. All other matrix cells and archetype descriptors below are working design hypotheses carried forward from the proposed point 2, subject to owner review; not a claim of approved numerical balance or canonical class names.

## Weapon identity matrix
P = primary supported archetype (require a legal viable route, not every allocation); S = situational alternative (investigate if a meaningful niche is intended; no parity requirement); X = no viability guarantee (legal discovery permitted; do not buff merely to equalize). Columns are main-hand weapon types, not equipment constraints.

| Affinity | Sword | Mace | Daggers | Two-Handed | Bow | Wand | Staff |
|---|---|---|---|---|---|---|---|
| Blood | P | S | P | P | S | X | X |
| Fury | S | S | P | P | P | X | X |
| Decay | P | S | P | S | S | P | P |
| Arcane | S | X | X | S | X | P | P |
| Aegis | P | P | X | S | X | P | S |
| Radiance | P | P | S | S | X | P | S |

P does NOT mean best, prescribed loadout, or guaranteed success in all matchups. S can outperform P in its niche. X is not an illegal combination and may become viable through organic hybrid synergy. Hybrids follow actual native tree topology and legal point budgets, not the union of two P rows. Never hard-code this matrix into the equipment, Forge, planner, talent, or simulation decision logic. Use it only to select research cohorts and interpret evidence. No obligation to force every cell or all possible hybrids into equal win rates.

## Intended archetypes and opportunity cost
Attributes below are design priorities, not changes to formulas or hard-coded weights. ST = single target; AoE = multiple targets. Off-hands listed are illustrative legal packages, not exclusive requirements. Armor preference is contingent on actual item/attribute tradeoffs.

| Affinity / archetype (descriptive) | Primary weapon packages | Preferred leverage | ST/AoE identity | Expected cost / weakness |
|---|---|---|---|---|
| Blood — Blood warrior | Sword + Shield or Dagger, Two-Handed, Daggers | AP/Strength, Bleed, hit cadence, sustain | Sustained ST, heavier hits or cleave by weapon | Healing contingent on offensive triggers; cannot have top burst, sustain and protection everywhere |
| Fury — Duelist / Berserker / Ranger | Dual Daggers, Two-Handed, Bow | Agility, attack speed, critical chance, AP | Rapid ST or weapon-specific multi-hit/cleave/piercing | Exposed to burst and attrition; no free tankiness |
| Decay — Plague Warrior | Sword + Dagger, Dual Daggers | AP, weapon damage, attack speed, Rot stacks | Sustained infection, spread and AoE where supported | Ramp-up; frequent hits do not necessarily mean larger ticks; heavy-hit Sword can legitimately beat Daggers |
| Decay — Dark Wizard / Necromancer | Wand + legal magical off-hand, Staff | SP/Intellect, mana and regeneration, Rot/curses/propagation | Sustained magic and infection/spread; viable ST and AoE routes | Shared mana cost of attacks and abilities; lower physical resilience, ramp-up; do not promise summons or new mechanics |
| Arcane — Elemental caster / Amplifier | Wand + Tome/Orb/Charm where legal, Staff | SP/Intellect, mana economy, elemental synergy | Burst, AoE, control or buffs depending on element; different niches | Resource/defense opportunity cost; no obligation for all elements to have same damage |
| Aegis — Guardian | Sword/Shield, Mace/Shield | Defense, Endurance, block, barrier | Mitigation and dependable sustained offense, AoE by weapon | Lower offensive efficiency; initial barrier not infinite regeneration |
| Aegis — Ward mage | Wand/Orb | SP, Barrier Power, mana, defense | Protection and bounded defensive offense | Resource/point cost; defensive conversions must not erase offensive sacrifice |
| Radiance — Light guardian | Sword/Shield, Mace/Shield | Endurance, Max HP, healing power, recovery | Attrition and consistent sustain; HP-linked AoE when relevant | Slower clear; vulnerable to sufficient burst, attrition or counter pressure rather than guaranteed immortality |
| Radiance — Light caster | Wand + legal magical off-hand | SP, mana, HP/healing, control | Recovery and light-linked magic, situational AoE | Weaker physical defense and resource tradeoff; not required to match Arcane burst |

Each P cell should have at least one legal, coherent viable build in its intended niche using attainable equipment and earned talent points. Assess progression rather than just idealized E10 loadouts. Viability does not mean equal win rate, identical optimal weapon, or 100% success. No numerical per-build floor imposed without owner approval; use representative reference builds, failure causes, time/resource efficiency and practical differences with uncertainty.

## Hybrids and emergent builds
Existing native legal combinations remain legal. Blood + Fury (offensive pressure), Fury + Radiance (offense with recovery), Radiance + Aegis (deep defense), Aegis + Arcane (ward magic), Arcane + Decay (magical corruption), Decay + Blood (physical attrition) are illustrative existing research archetypes, not guaranteed best or exhaustive. Verify native hybrid IDs/eligibility for each study. A hybrid must spend talent points and sacrifice pure specialization; strong synergy is desirable. No obligation to rescue every pair. Aegis + Arcane is an investigation candidate, not an approved nerf; Radiance + Aegis's weak control result alone does not require a buff.

## Decision rubric and stop conditions
1. Mechanics: resolve defects, invalid build/telemetry, activation and parity first. Missing counter is not nonactivation.
2. Identity: does a legal build do what its intended archetype promises in at least one relevant context? If P is systematically inaccessible or ineffective after earned progression and appropriate gearing, investigate the actual bottleneck. If X lacks synergy, stop unless a new design intention is approved.
3. Opportunity cost: compare matched equipment/talent budgets and same encounters. Assess wins, deaths/unresolved, ST/AoE, TTK on shared wins, effective damage, survival, resource cost and economic/progression efficiency. Do not reward HP remaining and win rate as interchangeable or conflate simulated seconds with wall-clock reward rate.
4. Dominance: flag a build only when it repeatedly makes meaningful alternatives redundant across relevant contexts AND has no meaningful cost (time, risk, gear/talent investment, mana, recovery, economic efficiency). A high peak or positive interaction alone is not proof. Test independent held-out matched seeds and legal equal-cost alternatives. Report uncertainty, attrition, scenario weights and failure cases. Keep controlled and natural evidence separate.
5. Freeze: a strong or viable build with meaningful tradeoffs and no confirmed defect stays untouched. An optional weak combination does not require correction. A demonstrated defect or supported archetype failing its niche, or robust dominance with no meaningful cost, qualifies for a focused hypothesis and candidate, not automatic tuning. Stop when evidence supports acceptable identity; do not endlessly reopen the same ability without new evidence.
6. Aggregate natural difficulty targets remain normal 85%, elite 70%, boss 50% (acceptable ±12.5 percentage points, ideal ±5). Not per-build quotas. Screen identity and progression before adjusting enemy coefficients; avoid power creep. Human playtesting remains required for experience, not simulated proof.

## Evidence at the freeze
B8.7C run 46425887734, summary artifact 15382580662: 1,536 controlled fights (16 builds x 12 seeds x 8 scenarios), 64 natural accounts / 4,289 fights, no timeouts. All 64 cleared E10; targeted cohort not population estimate. Radiance Sword 93/96, DPS 23.3, mean winning time 63.6 s; Arcane Wand 84/96, DPS 73.5, 19.0 s; Aegis + Arcane 95/96, DPS 52.0, 69.6% mean final HP, 28.2 s; Aegis Orb 87/96, DPS 40.5, 53.1% final HP, 34.6 s; Decay Wand 70/96, DPS 64.7 vs Decay Sword 86/96, DPS 52.3. All are exploratory; controlled kits are same-tier Rare, same-kit comparisons matched, cross-kit confounded; time denominators differ by outcome. B8.7B.2 earned-checkpoint replays found Decay caster funding weakness; B8.7C controlled Wand suggests potential, not confirmation of natural magical identity. Staff not validated in B8.7C. Need actual earned equipment/talents, mana funding and pressure survival for both P caster routes. No claim Rot is broken or daggers require buff. Radiance's time penalty may be acceptable if meaningful to player progression; evaluate effective reward per unit of actual relevant time and losses. Aegis + Arcane merits comparative stress and cost analysis before ablation. B8.7C raw defense opportunity counters were zero and tiny floating residuals affected barrier uptime; repair research-only observation before relying on precise opportunity/uptime values. No balance change approved.

## Roadmap / validation queue
- B8.8A: documentation and review of matrix; baseline frozen; confirmed Decay dual identity, other cells provisional. No new simulation.
- B8.8B: research-only stress curves, separate enemy damage, HP, defense at matched baseline and +10/20/30/40% candidate pressure (levels exploratory, not live values). Predeclare practical effects, screen efficiently, retain unresolved, validate fixture parity at zero pressure and match seeds/gear. Choose P archetypes and controls; include physical and magical Decay, pure Aegis/Radiance and Aegis+Arcane. No global enemy buff; no automatic conclusions from curves.
- B8.8C: natural progression/opportunity cost: time-to-clear and failure recovery, meaningful upgrades, extraction and resource use, route selection and risk, ability/weapon access. Distinguish offered/owned/equipped and actual mana starvation. Verify staff and wand separately. Measure simulated time vs wall-clock relevance, not assume a slow build is balanced.
- B8.8D: only evidenced problems, limited candidates; mechanical ablation and equal-cost choices where applicable, held-out tests and regression; owner approval before adoption. Target Aegis/Radiance individual audit only if B8.8B/C shows meaningful dominance or defect, not because they win often.
- B8.9: representative E10 elites/bosses calibration against aggregate targets; B9 later continuous scaling. Merchant/gems, new mechanics, broader expedition content and migration remain outside this phase.

Source: [B8.7C workflow](https://github.com/Skinny-lfg/wanderer-game/actions/runs/46425887734), [summary artifact](https://github.com/Skinny-lfg/wanderer-game/actions/runs/46425887734/artifacts/15382580662), [B8.7B.2](https://github.com/Skinny-lfg/wanderer-game/actions/runs/46417192488), [audit design](B8.7C-affinity-survivability.md). Latest owner decisions take precedence over provisional rows; preserve older reports as history.
