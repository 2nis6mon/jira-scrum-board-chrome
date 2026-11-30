# Epic 13 Context: Renommer un objectif pendant le sprint

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Permettre à l'équipe de renommer, depuis le Sprint Board, un objectif texte du sprint en cours sans que ses tickets le perdent. Aujourd'hui un objectif texte se renomme seulement dans Jira ; comme la réconciliation retrouve un objectif par son titre exact, un titre changé devient un objectif nouveau et ses tickets se retrouvent sans objectif. Le Sprint Planning sait déjà renommer en gardant l'identifiant, mais seulement pour le sprint en préparation. Epic sortie de l'Epic 12 le 30/11/2026 (Denis) : la story 12.5 y devient la 13.1. Décision produit de Denis du 30/11/2026 : l'écriture E8 (texte `goal`) est autorisée sur le sprint actif, pour ce renommage.

## Stories

- Story 13.1: Renommer un objectif du sprint en cours

## Requirements & Constraints

- Mode « texte du sprint » seulement ; en Goals Atlassian rien ne change (un Goal se renomme dans Atlassian, jamais créé ni modifié par l'extension).
- Écritures : E8 (`POST /rest/agile/1.0/sprint/{id}`, seul champ `goal`) puis E5 (propriété `sprintgoals.v1` du sprint), une fois chacune, avec relecture. Aucune nouvelle route ; seule la portée de E8 s'élargit au sprint actif.
- Une seule tentative par écriture, jamais de rejeu ; après un échec ou un résultat incertain, relire Jira et ne pas annoncer de réussite.
- Texte relu avant E8 égal à celui affiché, zone des objectifs de la propriété inchangée avant E5 ; sinon rien n'est écrit, le board est relu, l'avis demande de refaire.
- Le texte `goal` garde la ligne d'origine des autres objectifs (puces, emoji, numéros). Titre vide ou en double dans le même sprint refusé avant toute écriture.
- Droits : sans droit de modifier le sprint (règle de 0.43.1 : ni administrateur, ni « Gérer les sprints » sur les projets du board), le geste est désactivé avec sa raison ; droits indécidables : le geste part, une seule tentative. `canEdit` ne concerne que E6.
- Documents à aligner : règle « Écritures métier » d'AGENTS.md, `docs/technique/securite.md`, commentaire d'inventaire de `src/jira/writes.ts`, manuel et guides EN/ES. Textes en fr/en/es.
- Vérification : tests de `core`, tous les bancs Chrome de la CI (l'en-tête de swimlane est partagé avec le planning) ; essai sur le sandbox seulement avec l'accord de Denis.

## Technical Decisions

- Une fonction de `core` par intention (AD-2) : réutiliser la séquence de renommage du planning (E8 puis E5) en l'ouvrant au sprint actif, sans la dupliquer.
- Porte d'écriture unique du board (AD-6) ; `core` reçoit le writer décoré.
- `sprintgoals.v1` (AD-4) : écriture par la primitive du module propriétaire, fusion sur Jira frais, refus si la zone modifiée a changé ; clés inconnues conservées.
- `core` renvoie des résultats typés ou des `CoreError`, jamais de phrase ; avis en clés de catalogue.
- Le préfixe d'affichage d'un sprint (« S1 · ») n'est jamais écrit dans Jira.

## UX & Interaction Patterns

- Même geste que dans le Sprint Planning, sur l'en-tête d'objectif partagé board/planning : « Renommer », champ en place, Entrée ou sortie du champ valide, Échap annule, titre inchangé n'écrit rien.
- Plusieurs sprints actifs : seul le texte du sprint de l'objectif est écrit ; les objectifs d'un sprint étranger au board ne proposent pas « Renommer ».
- Le geste ne passe pas par le menu ⋯ « Affichage » (réglages E6).

## Cross-Story Dependencies

- Indépendante des autres epics. Le renommage fait directement dans Jira (« Objectif renommé ? Garder ses tickets ») pourra devenir une story de cette epic si le besoin se confirme ; la 13.1 se limite à le dire dans le manuel.
