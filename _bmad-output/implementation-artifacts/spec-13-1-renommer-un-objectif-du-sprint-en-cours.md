---
title: 'Story 13.1 : renommer un objectif du sprint en cours'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_commit: '50d0fdb320387e8e457e07887c51991a6b443f04'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-13-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Sur le Sprint Board, un objectif texte du sprint en cours ne se renomme que dans Jira ; la réconciliation retrouvant un objectif par son titre exact, ses tickets perdent alors leur objectif. Le Sprint Planning sait renommer en gardant l'identifiant, mais seulement pour un sprint futur.

**Approach:** Ouvrir `writeTextGoals` (E8 puis E5) au sprint actif sur demande explicite de l'appelant, et proposer « Renommer » sur l'en-tête d'un objectif texte du board : champ en place, mêmes règles que le planning.

## Boundaries & Constraints

**Always:** décision de Denis du 30/11/2026 : E8 (texte `goal`, seul champ) autorisé sur le sprint actif, pour ce renommage depuis le board. E8 puis E5, une fois chacun, relus ; texte relu = texte affiché, zone `[id, titre]` de la propriété = celle lue au chargement, sinon rien n'est écrit, board relu, avis « refaites ». Ligne d'origine gardée pour les autres objectifs. Identifiant, couleur, position et tickets conservés. Porte du board (AD-6), une seule tentative. Mode « texte du sprint » seulement. Textes fr/en/es.

**Never:** ni ajout ni suppression d'objectif du sprint en cours ; ni dates, nom ou état du sprint ; aucune nouvelle route ni lecture nouvelle (droits : `mypermissions`, `board/{id}/project`, déjà employées) ; pas de geste en mode Daily, ni sur un objectif d'un sprint d'un autre board, ni sur un Goal Atlassian ; pas dans le menu ⋯ « Affichage » (E6) ; le préfixe « S1 · » n'est jamais écrit ; aucune détection du renommage fait dans Jira (manuel seulement, story à part si le besoin se confirme).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Renommage | objectif « Payer » du sprint actif 42, Entrée sur « Payer en 1 clic » | E8 sur 42 puis E5, même id ; tickets restent sous l'objectif | N/A |
| Inchangé / vide / Échap | même titre, titre vide, Échap | rien n'est écrit, le titre de Jira revient | N/A |
| Titre en double | titre d'un autre objectif du même sprint (casse ignorée) | refus avant toute écriture, avis | aucun envoi |
| Texte changé dans Jira | `goal` relu ≠ texte affiché | rien n'est écrit, board relu | avis « refaites » |
| Zone de la propriété changée | `[id, titre]` relus ≠ chargement | rien n'est écrit, board relu | avis « refaites » |
| Sprint plus actif | sprint relu non `active` | rien n'est écrit | avis « n'est plus le sprint en cours » |
| Plusieurs sprints actifs | objectif du sprint 43 | seul le texte et la propriété de 43 sont écrits | N/A |
| Sans droit | « Gérer les sprints » refusé sur un projet du board, non administrateur | bouton désactivé, raison au survol | N/A |
| Droits indécidables | lecture des droits en échec | bouton actif ; refus de Jira affiché | une seule tentative |
| E5 en échec après E8 | E8 confirmé, E5 rejeté | avis « étapes confirmées : texte… », rien rejoué | board relu |

</frozen-after-approval>

## Code Map

- `src/core/sprintPlanning.ts` -- `futureSprint` (l. 345) garde les sprints futurs ; `writeTextGoals` (l. 419) porte E8 puis E5 ; `validPlanningGoals` (doublons, casse ignorée) ; `goalTextKeepingLines`. Report après clôture (l. 1268) appelle `writeTextGoals` : inchangé.
- `src/core/reasons.ts` -- `PlanningRefusal` (l. 58, `notFuture`) : ajouter `notActive`.
- `src/core/boardIssue.ts` / `boardSync.ts` -- `BoardSnapshot` : `goalSprintIds`, `goalSprintOf`, `storedTextGoalIds` (lu par sprint, `entry.known`), `activeSprints[].goal` (texte natif), `goalsOrigin` ; `goalsOfSprint`, `isForeignSprint`.
- `src/core/sprintPermissions.ts` -- `proposableSprintIds` + cache : règle de 0.43.1, indécidable = proposable.
- `src/app/model/PlanningModel.ts` -- `renameGoal`/`#textGoals`/`#gesture` : modèle du geste.
- `src/app/model/coreText.ts` -- `planningOutcomeMessage`, `planningRefusalCause` : avis et journal réutilisés.
- `src/app/model/BoardModel.ts` -- `#gate.run`, `writeNotice`, `#record`, `sync()`, `#writing()`.
- `src/app/views/board/BoardView.tsx` -- en-tête de swimlane (l. 1311–1396) : le titre-bouton sert au focus de l'objectif, ne pas le détourner.
- `src/app/views/planning/PlanningLanes.tsx` -- `GoalTitle` (l. 355) : champ en place à partager.
- `src/app/views/Icon.tsx` -- pas d'icône crayon.
- `src/jira/writes.ts`, `docs/technique/securite.md` (E8, l. 36), `AGENTS.md` (« Écritures métier »), `docs/manuel-utilisateur.md` + guides EN/ES -- portée de E8.

## Tasks & Acceptance

**Execution:**
- [x] `src/core/reasons.ts`, `src/core/sprintPlanning.ts` -- `TextGoalsInput.sprintState?: "future" | "active"` (défaut `future`) ; garde exacte `sprintIn(reader, id, state)` (`notFuture` / `notActive`), sans affaiblir `futureSprint` -- AD-2, une seule séquence.
- [x] `src/core/boardSync.ts`, `src/core/boardIssue.ts` -- `storedGoalProperties?: Record<sprintId, JsonValue | null>` : valeur brute lue par sprint réuni (absent si non lue) -- base de la zone protégée, comme `rawGoalProperty` du planning.
- [x] `src/app/model/BoardModel.ts` (ou service dédié) -- `renamableGoal(goalId)` → `{ kind: "ok" } | { kind: "hidden" } | { kind: "denied" }` ; `renameGoal(goalId, title)` : doublon refusé avant la porte, puis `writeTextGoals(..., sprintState: "active")` dans `#gate.run`, journal « objectif », `writeNotice` si non `done`, `sync()`. Droits : `proposableSprintIds` avec cache, lus à la première demande et vidés au changement de board.
- [x] `src/app/views/GoalTitleInput.tsx`, `PlanningLanes.tsx` -- extraire `GoalTitle` (comportement inchangé côté planning).
- [x] `src/app/views/board/BoardView.tsx`, `Icon.tsx`, styles -- bouton crayon « Renommer l'objectif » après le titre (pas en Daily) ; clic : champ en place, focus ; validé ou annulé : titre-bouton de retour ; désactivé avec raison.
- [x] `src/app/model/coreText.ts`, `src/i18n/` (+ `es/`) -- cause `notActive`, doublon, libellés du bouton et raison.
- [x] `src/jira/writes.ts`, `docs/technique/securite.md`, `AGENTS.md`, `docs/manuel-utilisateur.md`, guides EN/ES -- E8 aussi sur le sprint actif, pour le renommage depuis le board ; le manuel renvoie d'abord au renommage depuis le board et avertit qu'un renommage dans Jira détache les tickets.
- [x] `tests/core/sprintPlanning.test.ts`, `tests/core/boardSync.test.ts`, `tests/app/BoardModel.goals.test.ts` (ou nouveau), `tests/app/coreText.test.ts` -- matrice ci-dessus.
- [x] `scripts/verify-jira.mjs` -- renommer un objectif sur le board fictif : une E8 vers le sprint actif, titre affiché.
- [x] `CHANGELOG.md`, `package.json`, `package-lock.json`, `public/manifest.json` -- version mineure.

**Acceptance Criteria:**
- Given un board Scrum en « texte du sprint », when je renomme un objectif du sprint actif, then son titre est celui de Jira après relecture et ses tickets n'ont pas bougé.
- Given un objectif d'un sprint d'un autre board, un Goal Atlassian ou le mode Daily, when j'affiche l'en-tête, then aucun bouton « Renommer ».
- Given le Sprint Planning, when je renomme un objectif du sprint en préparation, then rien ne change (même champ, même écriture).

## Design Notes

Geste choisi seul (aucune décision produit en jeu) : un bouton crayon après le titre, car le clic sur le titre filtre déjà sur l'objectif et le menu ⋯ dépend des droits du board (E6). `canEdit` n'entre pas en jeu. Le refus « notActive » protège d'un sprint clôturé entre l'affichage et le geste.

## Verification

**Commands:**
- `npm run check` -- types, Biome, Vitest verts
- `npm run build` puis `verify:jira`, `verify:drag`, `verify:settings`, `verify:i18n`, `verify:planning`, `verify:planning:package`, `verify:loading` -- verts

**Manual checks (if no CLI):**
- Essai sur le sandbox seulement avec l'accord de Denis (non fait dans cette story sans son feu vert).

## Implementation Notes

- Service dédié `src/app/services/BoardGoalRenameService.ts` (`renamableGoalSprint`, droits, geste) ;
  `BoardModel` expose `renamableGoal`, `renameGoal`, `renamingGoalId`. Droits en signal par board
  (`RenameRefusals`) : lus au premier rendu d'un en-tête du sprint, sans écriture de signal pendant le rendu.
- Journal : nouvelle action `objectif` de `AuditEntry` (traduite « goal » / « objetivo »).
- Crayon : `aria-disabled` plutôt que `disabled`, pour garder le focus clavier et l'infobulle de la raison.
- Écart choisi seul : le contrôle Chrome est dans `verify-drag` (scénario `board-renommer` du harnais), pas
  dans `verify-jira`, dont la vue encadrée n'affiche que le refus d'autorisation (aucun board chargé).
- Hors spec, gardé : l'objectif d'un sprint dont la propriété n'a pas pu être lue n'offre pas le geste (zone
  protégée inconnue).

## Spec Change Log

## Review Triage Log

Revue faite dans la session, sans sous-agent (façon de travailler de Denis), sur les trois angles : contenu, cas limites, preuves.

| # | Constat | Verdict | Suite |
|---|---------|---------|-------|
| 1 | `BoardGoalRenameService` : un objectif lu dans le texte mais absent de la propriété recevait la couleur LOCALE du board (`snapshot.goals[].color`), écrite dans Jira par `textGoalsDocument` ; `withTextGoalLink` écrit la couleur de la position. | medium : préférence personnelle publiée dans la propriété partagée. | patch : couleur de la position passée à `writeTextGoals` (couleur stockée gardée par `textGoalsDocument`) ; régression dans `BoardModel.goalRename.test.ts`. |
| 2 | Le renommage retire de la propriété un objectif écarté par la réconciliation (renommé dans Jira) et ses liens. | false : même règle que le rattachement du board (`withTextGoalLink`, objectifs `knownGoalIds` non affichés retirés avec leurs liens) ; rien de nouveau. | rejeté. |
| 3 | `GoalTitleInput` : `stopPropagation` sur Échap pour protéger la sélection de cartes. | low : redondant, `useEscapeClearsSelection` ignore déjà un Échap `defaultPrevented` ou tapé dans un champ. | patch : supprimé. |
| 4 | Droits arrivés « refusés » pendant que le champ est ouvert : `editingTitle` reste vrai, le champ disparaît au profit du crayon grisé. | low : cas rare, aucun envoi possible (`rename` relit les refus). | rejeté (correctif = état supplémentaire). |
| 5 | Lignes en double dans le texte Jira : `validPlanningGoals` refuse et l'avis parle d'un « titre non vide sur une ligne ». | low : avis approximatif, rien n'est écrit ; comportement déjà celui du planning. | rejeté. |
