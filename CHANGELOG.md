# Historique

Les détails des anciennes versions et les validations restent dans Git. Les procédures actuelles
sont dans la [documentation technique](docs/technique/index.md).

## 0.56.0 — Renommer un objectif du sprint en cours

- Story 13.1 : sur le Sprint Board, en « texte du sprint », un crayon après le titre d'un objectif du
  sprint en cours ouvre un champ en place. Entrée ou sortie du champ écrit, Échap annule ; titre vide ou
  inchangé, rien n'est écrit ; titre d'un autre objectif du même sprint (casse ignorée), refusé avant
  toute écriture. L'objectif garde son identifiant, sa couleur, sa position et ses tickets.
- Décision de Denis du 30/11/2026 : E8 (texte `goal`, seul champ) est aussi écrit sur le sprint actif,
  pour ce renommage. Même séquence que le Sprint Planning (`writeTextGoals`, ouvert au sprint actif sur
  demande explicite) : E8 puis E5, une tentative chacune, relues ; texte et zone `[id, titre]` de la
  propriété relus égaux à l'affichage, sinon rien n'est écrit et le board est relu. Sprint relu non actif :
  refus « Ce sprint n'est plus le sprint en cours ». Ligne d'origine gardée pour les autres objectifs.
- Sans « Gérer les sprints » sur les projets du board (règle de 0.43.1, lectures déjà employées), le
  crayon reste grisé avec sa raison ; droits indécidables, le geste part et le refus de Jira est affiché.
  Ni en mode Daily, ni sur un objectif d'un sprint d'un autre board, ni en Goals Atlassian. Journal :
  action « objectif ». Textes FR/EN/ES ; manuel et guides EN/ES avertissent qu'un renommage fait dans
  Jira détache les tickets.
- Le champ en place du planning (`GoalTitleInput`) est partagé avec le board, sans changement côté planning.
- `npm run verify:drag` renomme un objectif au clavier sur le board fictif (scénario `board-renommer`) :
  une E8 vers le sprint actif puis une E5, titre relu affiché, tickets gardés.

## 0.55.1 — Écran du planning rangé par zone

- Story 8.42 (rétrospective de l'Epic 8, constat A1) : `src/app/views/planning/PlanningView.tsx`
  (1 940 lignes) est rangé en fichiers par zone : `PlanningFilters`, `PlanningHeader`, `SourcesColumn`,
  `PlanningLanes`, `PlanningCard`, avec `planningDrag` et `planningText` pour ce qu'ils partagent. Déplacement
  pur, vérifié ligne à ligne ; `PlanningView.tsx` garde l'écran principal et réexporte les types de glisser.
- Une seule copie de `sameOrder` (`core/reorder.ts`, au lieu de trois copies dans `BoardModel` et
  `pinnedGoals`) et de `sameIds` (`core/filters.ts`, au lieu de deux dans les modèles).
- Aucun changement visible, aucune écriture ni lecture Jira ; `PlanningModel.ts` n'est pas découpé.
- CI rouge depuis 0.55.0 corrigée : `verify:loading` lisait la première zone `role="status"` de la page,
  devenue celle du menu Parent (story 10.1), au lieu de la confirmation « Rapport copié » ; le banc
  cherche maintenant parmi toutes les zones d'annonce.

## 0.55.0 — Chercher un parent dans le filtre Parent

- Story 10.1 : le menu **Parent** du Sprint Board et du Sprint Planning commence par un champ de
  recherche. Il réduit la liste par clé ou résumé, accents et casse ignorés (règle de la recherche du
  board) ; le nombre de tickets de chaque parent ne change pas et « Sans parent » reste toujours affiché.
- Décisions de Denis (24/11/2026) : un parent coché que le texte ne trouve pas disparaît de la liste
  sans se décocher, le badge du menu le compte toujours ; les menus Personne, Type, Statut, Label et
  Sprint restent sans recherche.
- Le champ prend le focus à l'ouverture et se vide à chaque fermeture ; Échap efface le texte, puis
  ferme le menu. Nom du champ et nombre de résultats annoncés aux lecteurs d'écran, textes FR/EN/ES.
- `npm run verify:planning` contrôle aussi dans Chrome le menu Parent : seul à chercher, focus à
  l'ouverture, liste réduite, Échap en deux temps.
- Aucune lecture ni écriture Jira ajoutée ; `core/filters.ts` et les filtres des modèles sont inchangés.

## 0.54.1 — Sprint Planning sans interrupteur de compilation

- Demandé par Denis : l'interrupteur `SPRINT_PLANNING_ENABLED` (`__SPRINT_PLANNING_ENABLED__`) est supprimé.
  Sprint Planning est toujours présent, dans `dist/`, le paquet et les tests ; ses gardes dans
  `PlanningModel`, `AppModel`, `App`, la barre latérale et l'intégration Jira disparaissent, ainsi que le texte
  « Sprint Planning est désactivé dans cette version. » des catalogues anglais et espagnol.
- Retirés avec lui : le test `PlanningDisabled` et le test du paquet « coupé », les définitions des deux
  configurations Vite et l'entrée de la liste des interrupteurs. Santé du sprint et diagnostic gardent les leurs.
- Aucun changement visible ni d'écriture Jira : le paquet 0.54.0 avait déjà Sprint Planning actif.

## 0.54.0 — Sprint Planning activé dans le paquet

- Story 8.11 : Sprint Planning, jusque-là réservé à `dist/` et aux tests, est actif dans le paquet de
  distribution (`npm run package`). L'interrupteur reste fixé à la compilation (`vite.config.ts`), sans
  réglage ni option Chrome ; un mode de compilation inconnu le laisse désactivé et le garde-fou du code
  (entrée masquée, ouverture, lectures, gestes et fenêtres natives bloqués) reste testé.
- `npm run verify:planning:package` vérifie maintenant l'activation : interrupteur vrai, entrée présente,
  puis le même parcours que `verify:planning` sur le banc compilé en mode package.
- Résumés du Store (`_locales` FR/EN/ES) : « … Daily et préparation du sprint ». La fiche de publication
  (`docs/store/fiche.md`), les notes de version du planning, les descriptions et la politique de
  confidentialité, écrits en 8.41, se publient avec ce paquet, après le site (guide « Préparer le sprint »).
- Captures du planning renouvelées en mode package (`npm run store:screenshots:planning`) ; le script des
  captures du board attend maintenant l'entrée Sprint Planning sur un board Scrum.
- Aucun nouvel hôte, droit Chrome, endpoint d'écriture ni assouplissement de CSP. Droits du planning :
  ceux de Jira ; la décision « lecture seule annoncée ou découverte au premier refus » reste au backlog.

## 0.53.1 — Sprint Planning documenté avant son activation

- Demandé par Denis le 24/11/2026 (story 8.41) : toute la documentation de la vue Sprint Planning est
  prête avant l'activation (8.11). Aucun code de l'extension n'est modifié ; rien n'est publié.
- Manuel en français, anglais et espagnol : section « Préparer le sprint », et neuvième fiche du guide du
  site (« 9 fiches »), avec deux captures du planning sur données fictives
  (`npm run store:screenshots:planning`).
- Chrome Web Store : descriptions FR/EN/ES, notes de version du planning, section « Activation de Sprint
  Planning » de `docs/store/fiche.md` (résumés `_locales` proposés, permissions inchangées, captures à
  retenir sous la limite de cinq, instructions de revue), kit de publication complété.
- Politique de confidentialité FR/EN/ES mise à jour : plus de brouillons, écritures de Sprint Planning
  listées. Le site, la politique et le Store ne se publient qu'avec la version qui active Sprint Planning.

## 0.53.0 — Planning : plein écran, Clôturer et Démarrer en alternance

- Demandé par Denis : l'en-tête du Sprint Planning reprend le bouton plein écran du board.
- « Clôturer » et « Démarrer » s'alternent. Avec un sprint actif du board, seul « Clôturer » est
  montré (plusieurs sprints actifs : le menu « Clôturer un sprint ») et « Démarrer » est caché ; sans
  sprint actif, « Clôturer » est caché et seul « Démarrer » est montré, désactivé avec sa raison en
  infobulle si le sprint n'est plus un sprint futur.
- Les deux boutons ont le style du bouton Daily du board : plein, bleu, icône et texte. Aucun
  nouveau texte, aucune lecture ni écriture Jira.

## 0.52.2 — En-tête du planning allégé

- Retour de Denis : dans le Sprint Planning, le bouton « Retour au board » de l'en-tête et le texte
  « Un sprint est actif : clôturez-le avant de démarrer celui-ci. » sous « Démarrer » sont retirés.
  La barre latérale ramène au board ; « Démarrer » reste désactivé tant qu'un sprint est actif, et sa
  raison reste dans son infobulle. Aucune lecture ni écriture Jira.

## 0.52.1 — Le titre du sprint est le sélecteur du planning

- Retour de Denis : le planning écrivait le nom du sprint deux fois, dans le titre et dans la liste
  « Sprint à préparer ». La liste devient le titre lui-même : même taille, une petite flèche vers le
  bas, et le menu natif transparent par-dessus pour choisir un autre sprint. Nom accessible
  inchangé, aucun nouveau texte, aucune lecture ni écriture Jira.

## 0.52.0 — Avancement des swimlanes par type, sur le board et dans le planning

- Retour de Denis sur la story 8.40 : Build et les swimlanes par type affichent, comme un objectif,
  « n/N terminés · x/y pts », la barre par état (gris, bleu, vert) et sa légende (à faire, en cours,
  terminé), sur le Sprint Board et dans les sous-sections de « Sans objectif » du Sprint Planning.
- Le compte porte sur tous les tickets de la swimlane, recherche et filtres ignorés, comme pour un
  objectif ; un ticket sans colonne visible n'est pas compté, les tickets terminés du sprint en
  préparation non plus (8.23). Les points apparaissent dès qu'une estimation existe (board) ou si le
  board a un champ d'estimation (planning). Aucun nouveau texte, aucune lecture ni écriture Jira.

## 0.51.2 — « Sans objectif » du planning sans en-tête propre

- Retour de Denis sur la story 8.40 : l'en-tête de la section (« Sans objectif », nombre de tickets,
  « Dans le sprint, rattachés à aucun objectif ») faisait double emploi avec ceux des sous-sections
  par type. Il est retiré ; la section reste la zone de dépôt « sans objectif » (nom accessible
  inchangé). Le texte du sous-titre quitte les catalogues anglais et espagnol.

## 0.51.1 — « Sans objectif » du planning : même swimlane que sur le board

- Retour de Denis sur la story 8.40 : les sous-sections de « Sans objectif » reprennent l'en-tête
  d'une swimlane du board (chevron, nom, nombre de tickets, « Par défaut » pour une swimlane de type,
  teinte de la swimlane) et se plient ou se déplient pour laisser les tickets à la vue ou non. Build
  seule a aussi son en-tête. Le repli est celui de la séance : vidé au changement de board, sans lien
  avec le repli du board. Aucun nouveau texte, aucune lecture ni écriture Jira.

## 0.51.0 — Swimlanes par type dans « Sans objectif » du planning

- Demandé par Denis le 24/11/2026 (story 8.40) : dans le Sprint Planning, les tickets du sprint en
  préparation sans objectif étaient une liste plate. Ils sont rangés dans les swimlanes par type des
  réglages du board (Build, RUN, etc.), dans l'ordre du board, chaque sous-section avec son nom et son
  nombre de tickets ; les sous-sections vides ne sont pas affichées.
- Un type ignoré ou sans swimlane rejoint Build et une swimlane masquée sur le board reste visible :
  aucun ticket du sprint ne disparaît. Build seule garde le rendu d'avant. Gestes, totaux, charge et
  filtres inchangés ; aucune lecture ni écriture Jira, aucun nouveau texte. Sprint Planning reste
  expérimental (builds locaux et tests).
## 0.50.5 — Lot ajouté au sprint relu ticket par ticket (story 8.35, suite)

- Défaut D6, rejeu sur le sandbox du 06/11/2026 : un lot ajouté au sprint, appliqué par Jira,
  n'était plus montré ni dans le sprint ni dans le backlog, sans avis, jusqu'à l'actualisation.
  Même règle que pour un retrait : après un ajout confirmé (lot ou ticket seul), la relecture du
  planning est refaite tant que le sprint en préparation ne montre pas le ticket, puis il est dit
  « pas encore relu ». Renvoi groupé au backlog (0.50.4) conforme sur 3 passages au rejeu.

## 0.50.4 — Lot renvoyé au backlog relu ticket par ticket (story 8.35)

- Défaut D5 de l'essai 8.34 : après un renvoi groupé au backlog appliqué par Jira, un ticket restait
  affiché dans sa swimlane, sans avis, jusqu'à l'actualisation. Après un retrait confirmé (lot ou
  ticket seul, vers le backlog ou un autre sprint futur), la relecture du planning est refaite avec
  les délais de 8.26 tant qu'elle montre encore un de ces tickets dans le sprint en préparation ;
  au terme, il est dit « pas encore relu à sa nouvelle place ». Aucune écriture ajoutée ni rejouée ;
  cause déduite du code, renvoi de trois tickets à rejouer sur le sandbox.

## 0.50.3 — Fenêtres natives de clôture et de démarrage (story 8.27)

- Défauts D3 et D4 de l'essai 8.10. Le bouton « Terminer/Démarrer le sprint » n'est cliqué qu'une
  fois la page backlog chargée et le même bouton affiché 1,2 s ; toujours un seul clic.
- La fenêtre de Jira est attendue 20 s et reconnue quand la même reste affichée, même si son
  bandeau d'avertissement la redimensionne (« Start Sprint »).
- Page rendue après une fenêtre non reconnue : la fenêtre déjà ouverte est suivie et sa fermeture
  referme la popin. Jira qui quitte la page (son board après « Start ») referme aussi la popin et
  la vue relit Jira. Page rendue au bout de 15 s au lieu de 10. Aucune écriture ajoutée.
- Essai sur le sandbox le 06/11/2026 : clôture et démarrage conformes, fenêtres ouvertes seules et
  isolées, popin refermée après la clôture et après « Start ».
- Bancs `verify:planning` et `verify:drag` : sélection par Cmd+clic sous macOS, où Ctrl+clic ouvre
  le menu de la carte ; ils échouaient en local sur Mac, pas en CI.

## 0.50.2 — Revue de la story 8.25

- Revue du 06/11/2026 : un Goal Atlassian que le champ Goals d'un ticket désigne par sa clé
  (`GOAL-42`) n'était pas reconnu comme tel ; sur un site qui renvoie des clés, la première lecture
  ne se terminait jamais et plus aucun Goal neuf n'était masqué. Une seule définition de
  l'identifiant d'un Goal (ARI ou clé) sert désormais au décodage des tickets et à ce critère.
- Limite acceptée par Denis le 06/11/2026 : les couleurs des Goals (`goalColorIndex`, fusionnées
  avec la propriété du board) gardent la mémoire des Goals Atlassian déjà lus ; un board qui en a
  déjà lu ne refait pas de première lecture après une période en texte.
- Tests ajoutés : bascule de la source texte vers les Goals Atlassian, rechargement après une
  session en texte, Goal connu par sa clé. Aucune lecture ni écriture Jira ajoutée.

## 0.50.1 — Goals Atlassian visibles à leur première lecture

- Relevé par la revue du 02/11/2026 (story 8.25) : un board qui passait de la source texte aux
  Goals Atlassian, ou sortait d'un repli en texte, masquait à la première lecture des Goals tous les
  Goals liés à ses tickets. Les objectifs du texte, déjà connus du board, faisaient croire que cette
  première lecture avait déjà eu lieu.
- La première lecture des Goals Atlassian se reconnaît désormais à l'absence de Goal Atlassian
  connu : aucun Goal lié n'y est masqué. Ensuite, un Goal inconnu, non épinglé, introduit par un
  ticket arrive masqué comme avant. Un Goal épinglé au board Kanban pendant une lecture n'est pas
  masqué (test ajouté). Aucune lecture ni écriture Jira ajoutée.

## 0.50.0 — Déplacer plusieurs cartes du board vers un objectif

- Demandé par Denis le 05/11/2026 (story 8.33) : la sélection du board (Ctrl/Cmd+clic, Maj+clic,
  story 8.30) n'avait pas d'action groupée.
- Décision de Denis du 05/11/2026 : une sélection de plusieurs cartes ne change que d'objectif ou
  de swimlane, jamais d'état ni de rang. Glisser une carte de la sélection emmène tout le lot ;
  toutes les swimlanes, celle de départ comprise, sont alors des zones entières. Une swimlane qui
  refuse un ticket du lot est indisponible, et rien n'est écrit.
- Le menu d'une carte de la sélection affiche le nombre de tickets ; ses objectifs s'appliquent à
  tout le lot, top et basse priorité sont désactivés avec leur raison (nouveau texte en français,
  anglais et espagnol).
- Écritures : une seule écriture de la propriété du sprint par sprint en texte, détacher puis lier
  ticket par ticket en Goals Atlassian, aucune nouvelle route. 50 tickets au plus par geste. Une
  seule tentative, arrêt au premier échec ; l'avis dit les tickets confirmés et ceux à refaire, qui
  restent sélectionnés ; une entrée de journal par lot.
- Comme dans le planning, un ticket sélectionné puis masqué par un filtre reste dans le lot : la
  question reste ouverte au backlog.

## 0.49.1 — Changer d'objectif sur le board sans changer d'état

- Demandé par Denis le 05/11/2026 (story 8.32) : glisser une carte vers un autre objectif proposait
  une zone par colonne, et un même dépôt pouvait changer à la fois l'objectif, le statut et le rang.
- Décision de Denis du 05/11/2026 : changer d'objectif ou de swimlane ne change jamais l'état.
  Pendant un glisser, toute swimlane autre que celle de départ est une seule zone de dépôt, en-tête
  compris (swimlane repliée aussi), avec « Rattacher à cet objectif » ou « Retour dans la swimlane par
  défaut ». Lâchée n'importe où, la carte ne change que d'objectif et garde sa colonne et son rang.
  Une swimlane refusée pour ce type reste indisponible, avec son message au survol.
- Dans la swimlane de départ, rien ne change : zones de statut, formulaire natif et rang.
- Aucune lecture ni écriture Jira ajoutée ; le chemin « objectif et colonne » d'un même dépôt n'est
  plus emprunté. Aucun nouveau texte.

## 0.49.0 — Les mêmes gestes à la souris sur une carte du board et du planning

- Signalé par Denis le 04/11/2026 (story 8.30) : sur le Sprint Board, un Ctrl+clic sur une carte
  ouvrait le ticket dans un nouvel onglet, alors que le même geste sélectionne la carte dans le
  Sprint Planning. Dans le planning, seule la clé ouvrait la fiche.
- Décision de Denis du 04/11/2026, appliquée aux deux écrans : un clic simple n'importe où sur la
  carte ouvre la fiche native Jira (les boutons de la carte gardent leur action) ; le clic du
  milieu ouvre le ticket dans un nouvel onglet ; Ctrl/Cmd+clic et Maj+clic (plage dans la même
  colonne) sélectionnent, sans onglet ni fenêtre.
- Sur le board, la sélection a le même repère et le même compteur que dans le planning ; Échap ou
  « Vider la sélection » la vident. Elle n'a pas encore d'action groupée (glisser, menu), qui
  reste à décider. Aucune lecture ni écriture Jira ajoutée. Nouveau texte « Échap vide la
  sélection. » en français, anglais et espagnol.

## 0.48.9 — Sprint Planning : le sprint actif quitte « Où sont les tickets » (builds locaux)

- Signalé par Denis le 04/11/2026 (story 8.31) : le reste à faire du sprint actif figurait en bas
  de « Où sont les tickets », en consultation. Ses cartes ne se sélectionnaient ni ne se
  glissaient, ce qui faisait perdre du temps à qui cherchait des tickets à planifier.
- La colonne ne montre plus que les autres sprints futurs et le backlog : plus de section du
  sprint actif, ni dans les comptes, les options de filtre ou le périmètre des filtres rapides Jira.
  Clôture, démarrage et report des objectifs ne changent pas. Les tickets d'un sprint actif ne sont
  plus lus, sauf pour un sprint d'un autre board, qu'il faut savoir vide pour ne pas le proposer à
  la clôture. Aucune écriture ajoutée.

## 0.48.8 — Sprint Planning : la vue reste immobile avec une sélection lointaine (builds locaux)

- Constaté lors de l'essai réel 8.10 du 03/11/2026 (story 8.28) : avec des cartes sélectionnées bas
  dans « Où sont les tickets », la page entière du planning s'allongeait et défilait (jusqu'à
  2 835 px pendant un glisser), emportant l'en-tête et les filtres. En cause, l'annonce
  « Sélectionné » destinée aux lecteurs d'écran, qui échappait à sa colonne.
- Seules les colonnes défilent désormais : cette annonce reste dans sa carte, et les libellés
  masqués des pastilles d'état des objectifs dans leur colonne. Aucun texte visible ni aucune
  lecture ou écriture Jira ne change. Le banc Chrome mesure la hauteur de la vue après une
  sélection en bas de colonne et pendant un glisser.

## 0.48.7 — Sprint Board : un ticket classé reste à sa place

- Signalé par Denis le 03/11/2026 (story 8.29) : après un changement de rang sur le board (glisser
  dans une colonne, ou top / basse priorité du menu), la carte revenait à sa position initiale ; un
  refresh la montrait au bon rang. Jira avait bien enregistré le rang, mais le board se relisait
  avant que la route de ses tickets le montre (même délai d'indexation qu'en 0.48.6).
- Le board relit désormais l'ordre jusqu'à voir le nouveau rang (cinq lectures légères au plus,
  ~5,5 s), puis se relit une fois ; aucune écriture n'est rejouée. Si Jira ne le montre toujours pas,
  un avis dit qu'il a reçu le classement et invite à actualiser. Nouveaux textes en français, anglais
  et espagnol.

## 0.48.6 — Sprint Planning : un geste confirmé malgré le délai d'indexation de Jira (builds locaux)

- Constaté lors de l'essai réel 8.10 du 03/11/2026 (story 8.26) : sur un vrai Jira, la route des
  tickets du board relue juste après un ajout au sprint (E9), un rang (E2) ou un retour au backlog
  (E10) ne montrait pas encore le changement ; 7 gestes sur 7 étaient annoncés « Écriture non
  confirmée », le lien vers l'objectif n'était jamais écrit et un ticket ajouté apparaissait à la
  fois dans le backlog et dans le sprint.
- Le planning relit désormais la même route jusqu'à voir le changement (cinq lectures au plus,
  ~5,5 s), puis poursuit le geste ; aucune écriture n'est jamais rejouée. Si Jira ne montre toujours
  pas le changement, l'avis dit qu'il a reçu l'écriture et invite à actualiser ; dans un lot, ces
  tickets sont « pas encore relus » au lieu d'« à refaire » et quittent la sélection.
- Un ticket relu dans le sprint en préparation n'apparaît plus dans le backlog ni dans un autre
  sprint futur relus en retard. Nouveaux textes en français, anglais et espagnol.

## 0.48.5 — Le board et le planning défilent pendant le glisser d'un ticket

- Signalé par Denis le 02/11/2026 (story 8.24) : pendant le glisser d'une carte, approcher le bord
  haut ou bas du board (gauche ou droit s'il déborde en largeur) le fait défiler, d'autant plus vite
  que le pointeur est près du bord ; un objectif hors de l'écran devient accessible. Même mécanisme
  pour les deux colonnes du Sprint Planning (builds locaux) : seule la colonne survolée défile.
  Arrêt au dépôt, à l'abandon, hors de la bande ou de la vue. Glisser natif inchangé (zones de
  dépôt, données transmises) ; aucune lecture ni écriture Jira, aucun texte nouveau.
- Décision de Denis du 03/11/2026 : la molette ne défile pas pendant le glisser natif ; la faire
  fonctionner demanderait de remplacer ce glisser, hors de cette version.

## 0.48.4 — Sprint Planning : plus de tickets terminés dans le sprint en préparation (builds locaux)

- Décision de Denis du 02/11/2026 après essai sur le sandbox (story 8.23) : le sprint en
  préparation ne montre plus les tickets de la dernière colonne du board, comme « Où sont les
  tickets » depuis la 8.22. Ils ne sont plus comptés dans la charge, l'avancement des objectifs, les
  filtres ni le compteur de tickets, et ne peuvent plus être sélectionnés. La partie « terminé » des
  barres ne montre plus que le déjà livré des sprints précédents. Aucune lecture ni écriture en plus.

## 0.48.3 — Sprint Planning : le menu des sprints écarte vraiment les sprints d'un autre board (builds locaux)

- Constaté par Denis le 02/11/2026 sur le Jira sandbox : malgré 0.48.2, « APP : Backlog
  tech/dette » restait dans le menu « Sprint à préparer ». La lecture de ses tickets ne demandait
  que leur statut ; sans leur type, chaque ticket était jugé illisible, et un sprint illisible est
  gardé par prudence. Le menu lit désormais type et statut, et applique la règle de 0.48.2. Le
  Jira fictif des tests ne renvoie plus que les champs demandés pour ce sprint.

## 0.48.2 — Sprint Planning : plus de sprints d'un autre board aux tickets masqués (builds locaux)

- Constaté par Denis le 02/11/2026 sur le Jira sandbox : un sprint d'un autre board dont tous les
  tickets du board sont terminés (dernière colonne) ou sans colonne paraissait vide dans le
  planning, ces tickets y étant masqués depuis la 8.22, mais restait proposé. Il est désormais
  écarté comme un sprint vide : « vide » veut dire sans ticket restant à faire ou en cours selon
  les colonnes du board. Un sprint du board reste proposé. Aucune lecture en plus.

## 0.48.1 — Sprint Planning : plus de sprints vides d'un autre board (builds locaux)

- Signalé par Denis le 02/11/2026 : un sprint d'un autre board (son board d'origine, connu par
  Jira) qui ne contient aucun ticket du board n'apparaît plus dans le planning : ni dans le menu
  des sprints à préparer, ni dans « Où sont les tickets », ni dans « Vers {sprint} », ni à la
  clôture. Un sprint du board, même vide, reste proposé. Lectures seules.

## 0.48.0 — Le même menu de carte sur le board et dans le planning

- Demande de Denis du 02/11/2026 (story 8.19) : le Sprint Board et le Sprint Planning (builds
  locaux) ouvrent le même menu de carte, au clic droit, par Maj+F10, la touche Menu ou le bouton ⋯
  du planning : mêmes sous-menus au survol et au clavier, mêmes raisons quand une action n'est pas
  possible. Chaque objectif a sa pastille de couleur à gauche de son nom, aussi sur le board.
- Dans le planning, « Retirer du sprint › » regroupe « Renvoyer au backlog » et les autres sprints
  futurs, et un ticket du sprint en préparation peut être mis en **top** ou en **basse priorité** :
  en tête ou en fin de la swimlane de son objectif (« Sans objectif » compris), par la même
  écriture de rang que le board, relue. Aucune nouvelle écriture.

## 0.47.2 — Sprint Planning : le déjà livré dans la partie terminée de la barre (builds locaux)

- Demande de Denis du 02/11/2026 (story 8.21) : le déjà livré d'un objectif n'est plus une mention
  à part. Il prolonge le vert du terminé dans la barre, hachuré, et la légende de « Terminé » le
  cite (« Terminé : 3 tickets · 5 pts, plus déjà livré : 2 tickets · 8 pts »). La charge, la
  vélocité et « n/N terminés » ne comptent toujours que le sprint en préparation.
- Le déjà livré suit la règle des colonnes : un ticket compte s'il est aujourd'hui dans la dernière
  colonne du board, en objectifs texte comme en Goals Atlassian.

## 0.47.1 — Sprint Planning : plus de tickets terminés dans « Où sont les tickets » (builds locaux)

- Essai du 02/11/2026 (story 8.22) : la colonne montrait des tickets annulés ou terminés que le
  backlog Jira ne montre pas. Jira masque de son backlog les statuts de la dernière colonne du
  board, mais sa lecture les renvoie quand même.
- Le backlog, les autres sprints futurs et le reste à faire des sprints actifs ne montrent plus que
  les tickets dont le statut est dans une colonne du board autre que la dernière ; un statut
  rattaché à aucune colonne est masqué aussi. Les tickets terminés du sprint en préparation restent
  visibles et comptés.

## 0.47.0 — Un seul en-tête d'objectif et une seule règle d'état

- Décisions de Denis du 02/11/2026 (story 8.20) : l'état d'un ticket vient toujours des colonnes
  du board, jamais de la catégorie de statut Jira. Première colonne : à faire ; colonnes du milieu :
  en cours ; dernière : terminé. Sur le Sprint Board, la barre et les chiffres du sprint, la santé
  du sprint, les tickets vieillissants et les sous-tâches suivent désormais cette règle, comme
  l'en-tête des objectifs et le report.
- Un ticket dont le statut n'est dans aucune colonne visible (« Annulé » non rattaché, par
  exemple) n'est plus compté nulle part : un objectif ne reste plus « non atteint » à cause d'un
  ticket invisible. L'avis « non affichés, comme dans Jira » reste, et le planning l'affiche aussi.
- Le Sprint Board et le Sprint Planning (builds locaux) partagent le même en-tête d'objectif :
  marqueur « atteint », « n/N terminés · x/y pts », une barre empilée gris / bleu / vert
  proportionnelle aux points et sa légende chiffrée. La barre du sprint en haut de page prend la
  même forme.

## 0.46.0 — Sprint Planning : estimer un ticket pendant la séance (builds locaux)

- Essai du 02/11/2026 (story 8.17) : pour chiffrer une story en séance, il fallait ouvrir sa fiche.
- Sur un board estimé par un champ (story points), la valeur d'une carte du sprint en préparation
  ou d'une source (« ? » si vide) s'ouvre au clic ; **Entrée** ou la sortie du champ écrivent
  l'estimation dans Jira, **Échap** annule, une valeur vide ou inchangée n'écrit rien. La carte et
  la charge du sprint affichent la valeur relue.
- Nouvelle écriture E11 (décision de Denis du 02/11/2026), contrat vérifié dans la documentation
  officielle : `PUT /rest/agile/1.0/issue/{clé}/estimation?boardId=`, seule la valeur. Estimation
  modifiée dans Jira depuis l'affichage, ou champ différent : rien n'est écrit, l'avis le dit et
  la page est relue. Une seule tentative.
- Sans champ d'estimation, avec le temps estimé, ou en consultation, la valeur reste affichée sans
  être modifiable : la fiche Jira reste le recours.

## 0.45.0 — Sprint Planning : déplacer plusieurs tickets ensemble (builds locaux)

- Essai du 02/11/2026 (story 8.15) : pour répartir un lot, il fallait répéter le même
  glisser-déposer pour chaque ticket.
- **Ctrl+clic** (Cmd+clic sur macOS) ajoute ou retire une carte de la sélection, **Maj+clic**
  prend la plage dans la même section ; le nombre de tickets sélectionnés s'affiche à côté des
  filtres, **Échap** ou **Vider la sélection** la vide. Les cartes en consultation ne se
  sélectionnent pas.
- Une carte sélectionnée emmène toute la sélection, au glissé comme par son menu : objectif,
  « Sans objectif », backlog ou autre sprint futur (un lot ne quitte le sprint que s'il y est
  tout entier). Un lot = une seule écriture par étape (ajout au sprint, retour au backlog, liens du
  texte) ; en Goals Atlassian, un lien par ticket. Au-delà de 50 tickets, le lot est refusé avant
  toute écriture.
- En cas d'échec, rien n'est rejoué : l'avis et le journal disent les tickets confirmés et ceux
  à refaire, qui restent sélectionnés.

## 0.44.0 — Sprint Planning : avancement de chaque objectif (builds locaux)

- Essai du 02/11/2026 (story 8.16) : un objectif reporté ou un Goal suivi sur plusieurs sprints ne
  disait ni où il en était ni ce qui avait déjà été livré.
- L'en-tête de chaque objectif montre « n/N terminés » et sa barre, comme la page du sprint, puis
  la répartition **à faire**, **en cours**, **terminé** en points (ou en tickets sans champ
  d'estimation), selon la catégorie du statut Jira.
- **Déjà livré** s'affiche à part, jamais compté dans la charge : pour un objectif texte reporté,
  les tickets terminés qui lui étaient rattachés dans les sprints clos, en remontant ses reports
  (10 sprints au plus) ; pour un Goal Atlassian, ses tickets terminés hors du sprint, lus par
  Jira. Une lecture incomplète est signalée. Lectures seules, faites quand les objectifs changent.

## 0.43.1 — Sprint Planning : seulement les sprints que vous pouvez modifier (builds locaux)

- Essai du 02/11/2026 : le menu des sprints à préparer proposait un sprint d'un autre board,
  remonté par le filtre ; y ajouter un objectif échouait (« Only a Jira administrator can update
  this sprint »).
- Le planning lit vos droits (lectures seules) : administrateur de Jira, ou « Gérer les sprints »
  sur tous les projets du board d'origine du sprint. Un sprint refusé n'est plus proposé : ni
  dans le menu des sprints à préparer, ni dans « Où sont les tickets » (ses tickets ne sont pas
  lus), ni dans « Vers {sprint} ». Un sprint actif refusé reste en consultation, sans « Clôturer ».
- Cas indécidable (sprint sans board d'origine, board sans projet, droit illisible) : le sprint
  reste proposé et le refus de Jira s'affiche au premier geste. Sans aucun sprint futur
  modifiable, l'écran le dit. Droits relus à l'actualisation.

## 0.43.0 — Sprint Planning : filtres de la page du sprint (builds locaux)

- Essai du 02/11/2026 (story 8.14) : le planning n'avait qu'une recherche par clé et résumé ; un PO
  ne retrouvait pas les tickets d'une personne, d'un type ou d'un parent.
- À côté de la recherche `/`, la barre de la page du sprint, avec ses composants et ses règles :
  **Bloqués** (lien Jira « est bloqué par »), filtres rapides du board Jira, puis **Personne**,
  **Type**, **Parent**, **Statut** et **Label**, avec les valeurs présentes dans le sprint en
  préparation et ses sources, et **Réinitialiser (N)**. Ni Priorité, ni Composant (retirés de la
  page du sprint en 0.14.2), ni « Ajoutés » ou « Reportés ».
- Les filtres réduisent les swimlanes, « Sans objectif » et « Où sont les tickets » ; les totaux
  des objectifs et la charge du sprint restent calculés sans eux. Ils sont propres au planning et
  vidés au changement de board.
- Les filtres rapides Jira sont évalués par Jira sur le périmètre du planning : sprint préparé,
  autres sprints futurs, sprints actifs et backlog (`sprint is EMPTY`, ou passé par un sprint clos
  sans être terminé, pour ne pas relire tout l'historique), une lecture par filtre, en
  intersection, réévalués après chaque relecture du planning. Un JQL refusé désactive les filtres rapides avec un avis,
  sans nouvelle tentative, et garde les autres filtres. Lecture seule : rien n'est écrit.
- Un menu de filtre ouvert près du bord droit d'une fenêtre étroite reste à l'écran.

## 0.42.3 — Objectifs du sprint démarré visibles sur le board

- Essai du 02/11/2026 : après le démarrage du sprint préparé, ses objectifs créés pendant le
  planning arrivaient masqués (œil fermé) sur le Sprint Board ; seuls les objectifs reportés
  restaient visibles.
- Après la première lecture, seul un Goal Atlassian inconnu introduit par un ticket, et épinglé
  nulle part (ni sur un sprint réuni, ni dans le repli local, ni au board Kanban), arrive masqué.
  Un Goal dont l'épinglage n'a pas pu être lu n'est pas masqué. Les objectifs texte d'un sprint ne
  sont plus jamais masqués d'office, y compris en repli texte quand les Goals sont illisibles. Le
  masquage reste local, rien n'est écrit dans Jira.
- Un objectif masqué à tort par une version précédente le reste : il se réaffiche depuis
  **Masqués du board**.

## 0.42.2 — Sprint Planning : type, priorité et statut sur la carte, menu au clic droit (builds locaux)

- Essai du 02/11/2026 (stories 8.12 et 8.13) : la carte du planning ne montrait que la lettre du
  type, son statut seulement en consultation, et son menu ne s'ouvrait que par ⋯.
- Carte : icônes Jira du type, à gauche de la clé, et de la priorité, comme sur le board (lettre du
  libellé si l'image manque) ; pastille du statut sur toutes les cartes, teintée selon sa catégorie
  (à faire en gris, en cours en bleu, terminé en vert, autre neutre), son nom complet en info-bulle.
  Aucun champ ni appel d'API en plus ; seules les icônes absentes du cache sont téléchargées, sur le
  site Jira.
- Menu de carte : le même menu que ⋯, avec les mêmes entrées et écritures, s'ouvre au point du clic
  droit, ou sous la carte avec **Maj+F10** ou la touche **Menu** ; le focus va à la première entrée
  active, puis revient à l'élément de la carte qui l'avait (sinon au ⋯) avec Échap ou une action.
  Une carte en consultation garde le menu du navigateur. Après une action choisie depuis ⋯, le
  focus revient désormais au ⋯ au lieu de se perdre.

## 0.42.1 — Sprint Planning : clôturer le bon sprint et dire ce qui a été reporté (builds locaux)

- Essai du 02/11/2026 : avec deux sprints actifs, la clôture visait le premier et rien n'était dit.
  Plusieurs sprints actifs : **Clôturer un sprint** ouvre la liste de leurs noms ; la fenêtre native
  est celle du sprint choisi et le report lit ses objectifs. Un seul : **Clôturer {nom}**, inchangé.
- Après la fenêtre native, l'état du sprint est relu à 0, 1, 3, 6 et 10 s (« Clôture en cours dans
  Jira… ») : une clôture que Jira enregistre avec retard est reportée ; une fenêtre annulée est
  annoncée après environ 10 s. Pendant cette vérification, les gestes, le retour au board, le
  changement de board et la déconnexion attendent ; un second `refresh` est ignoré.
- Compte rendu de chaque clôture au-dessus des swimlanes, jusqu'à sa fermeture : résumé, puis chaque
  objectif du sprint clos, reporté ou non avec sa raison (aucun ticket, tickets tous dans la dernière
  colonne, déjà dans le sprint préparé) et ses tickets ; lecture partielle des Goals signalée. Une
  entrée de journal par report, du sprint clos vers le sprint préparé.
- Page hôte : une fenêtre de Jira remontée, ou la fenêtre de suite ouverte après la validation de la
  clôture (rétrospective, page Confluence), est suivie et montrée au lieu de refermer la popin ;
  l'utilisateur seul la remplit ou la ferme, et le report part ensuite.

## 0.42.0 — Sprint Planning en direct dans Jira (builds locaux)

- Sprint Planning suit la décision du 01/11/2026 : chaque geste écrit aussitôt dans Jira, seule
  source, par la porte d'écriture du board, avec une seule tentative et une relecture qui conditionne
  chaque écriture. Plus de brouillon local ni de « Publier » : les anciens brouillons
  `sprint-planning.v1` sont effacés à l'ouverture du planning (et toujours à la déconnexion).
- Écran dans la grammaire de la page du sprint : sprint futur préparé et menu des sprints futurs,
  champ **Vélocité de l'équipe** et charge, colonne **Où sont les tickets** (autres sprints futurs,
  backlog, reste à faire du sprint actif en consultation), une swimlane par objectif puis **Sans
  objectif**, recherche `/` commune.
- Objectifs texte : ajout, renommage (Entrée ou sortie du champ, Échap annule), ordre et suppression
  écrivent le texte du sprint (E8) puis `sprintgoals.v1` (E5) ; un texte changé dans Jira depuis
  l'affichage n'écrit rien et demande de refaire. Goals Atlassian : recherche par nom et épinglage,
  jamais de création.
- Ticket posé sur un objectif, par glisser-déposer ou menu ⋯ : ajout au sprint (E9, aussi depuis un
  autre sprint futur) puis rattachement. Retrait du seul sprint en préparation, vers le backlog
  (nouvelle écriture E10, `POST /rest/agile/1.0/backlog/issue`) ou un autre sprint futur.
- Vélocité partagée : nouveau champ facultatif `velocity` de `sprintgoals.v1`, écrit quand il est
  validé ; une propriété sans ce champ reste lisible.
- Clôture et démarrage par les fenêtres natives de Jira, que l'utilisateur seul remplit
  (message `sprint-dialog` vers la page hôte). « Démarrer » reste désactivé avec sa raison tant
  qu'un sprint est actif. Après une clôture confirmée, les objectifs non atteints sont reportés sur
  le sprint préparé ; une fenêtre annulée ne reporte rien.
- Avis du planning en clés de catalogue, traduits en anglais et en espagnol.
- Toujours désactivé dans le paquet distribué (`npm run package`) jusqu'à l'essai sur un vrai Jira.
  `npm run verify:planning` déroule ces gestes sur le faux Jira (fenêtres natives simulées, 640 et
  390 px) ; `verify:planning:package` vérifie l'absence d'entrée, de requête et d'écriture.

## 0.41.1 — Menu de carte : liste des objectifs ouverte au survol

- Dans le menu d'une carte, la liste de **Envoyer vers un goal** devient un sous-menu à côté du
  menu, à droite ou à gauche faute de place, au lieu de se déplier dessous après un clic. Elle
  s'ouvre après 150 ms de survol, sans prendre le focus, et se referme au plus tard 300 ms après
  que le pointeur a quitté la ligne et la liste ; un trajet en diagonale vers elle la garde
  ouverte. Un clic sur la ligne l'ouvre et y met le focus, sans la refermer ; le clavier ne change
  pas. Aucune écriture nouvelle.
- `npm run verify:drag` contrôle aussi le menu de carte dans Chrome : clic droit, survol, trajet
  en diagonale, envoi vers un goal (une écriture), côté gauche près du bord et fermeture.

## 0.41.0 — Menu de carte : décisions après la rétrospective de l'Epic 3

- En Daily, toutes les actions du menu d'une carte sont permises, dont **Envoyer vers un goal**
  (décision de Denis du 31/10/2026) ; seule une écriture en cours les désactive.
- **Mettre en top / basse priorité** classe le ticket dans l'ordre de lecture de Jira, parmi les
  tickets de son sprint quand plusieurs sont affichés (le board les montre l'un après l'autre). Le
  champ de rang du board n'est plus lu : la configuration locale ne porte plus `rankFieldId`, la
  raison « Ordre de rang Jira indisponible » disparaît, et l'écart entre champ lu et champ écrit
  n'a plus lieu d'être.

## 0.40.0 — Mettre un ticket en top ou en basse priorité depuis son menu

- Le menu d'une carte propose **Mettre en top priorité** et **Mettre en basse priorité** : une seule
  écriture de rang (`PUT /rest/agile/1.0/issue/rank`, E2 existante) place le ticket avant le
  premier, ou après le dernier, ticket de sa swimlane, toutes colonnes et tous sprints actifs
  confondus, filtres ignorés. Une sous-tâche se classe parmi les sous-tâches du même parent. Le
  champ Priorité de Jira n'est jamais modifié. Même fin de chemin que le glisser-déposer : une
  seule tentative, journal « classement », avis et repère **Déplacement à vérifier** après un
  échec, board relu.
- L'ordre de rang Jira est lu dans le champ de rang déclaré par le board
  (`ranking.rankCustomFieldId` de la configuration, déjà lue), demandé avec les tickets, sans
  requête de plus. Sans ce rang, ou avec des compartiments LexoRank mêlés pendant un rééquilibrage,
  l'ordre de lecture fait foi dans un seul sprint ; sur plusieurs sprints, les deux actions sont
  désactivées (« Ordre de rang Jira indisponible »). Une configuration locale plus ancienne est
  relue sans erreur, mais ne connaît le rang entre sprints qu'après
  **Relire colonnes et types depuis Jira**, ce que la raison affichée rappelle.
- Les actions restent permises en Daily et en présentation ; elles sont désactivées, avec leur
  raison, pendant une écriture, quand le ticket est déjà en tête ou en fin de sa swimlane, ou pour
  une sous-tâche sans autre sous-tâche de son parent dans la swimlane.

## 0.39.0 — Envoyer un ticket vers un goal depuis son menu

- Un clic droit sur une carte (ou **Maj+F10**, ou la touche **Menu**, la carte ayant le focus) ouvre
  le menu de l'extension à la place de celui du navigateur, qui reste disponible hors des cartes.
  **Envoyer vers un goal** liste les objectifs visibles du board, dans l'ordre des swimlanes et
  préfixés de leur sprint comme elles, sans celui du ticket, puis **Retirer du goal** s'il en a un
  (retour dans la swimlane de son type, sinon Build). Le rattachement suit exactement le chemin du
  glisser-déposer : une seule écriture de rattachement (propriété du sprint en mode texte, lien
  Goal Atlassian sinon), colonne et rang inchangés, board relu, repère **Déplacement à vérifier**
  après un échec, sans nouvelle tentative. Aucune nouvelle écriture Jira.
- L'action est désactivée, avec sa raison, pendant une écriture, en Daily ou faute d'objectif où
  envoyer le ticket. Le menu se parcourt au clavier (flèches, Début/Fin, Entrée/Espace, flèche
  droite/gauche pour la liste des objectifs) et se ferme par Échap, Tab, un clic ailleurs, le
  défilement ou après une action, en rendant le focus à la carte. En présentation, il suit le zoom.

## 0.38.1 — Dépendances des services vérifiées

- Les services n'importent plus des modèles que des types et `model/messages.ts`, comme le veut la
  règle de dépendances ; les tests vérifient aussi que les vues n'importent des services que des
  types, `platform` d'`integration` que des types, et que `src/i18n/` et `featureFlags.ts`
  n'importent rien d'autre de `src/`. Comportement inchangé.
- L'entrée 0.36.2 décrit désormais exactement les changements visibles du journal et de la
  déconnexion.

## 0.38.0 — Voir les tickets reportés du sprint précédent

- En Scrum, le filtre rapide **Reportés (N)**, à côté de **Bloqués** et **Ajoutés**, ne garde que
  les tickets que Jira a reportés dans un sprint du board à la clôture d'un sprint du board. Le
  nombre réunit tous les sprints du board, quels que soient les filtres, et le filtre se combine
  avec le filtre **Sprint**. Ajouts ou retours depuis le backlog, déplacements depuis un sprint
  ouvert, sprints d'un autre board et tickets sans historique ne sont pas comptés. Calculé sur
  l'historique Sprint et les sprints clos du ticket (`closedSprints`, ajouté aux champs déjà lus) :
  aucune requête Jira en plus, aucun compteur dans l'en-tête, absent en Kanban.

## 0.37.0 — Épingler les Goals du sprint de mon choix

- En Scrum « Goals Atlassian » avec au moins deux sprints actifs du board, l'onglet **Objectifs**
  propose le **Sprint de l'épinglage** (premier sprint présélectionné, jamais un sprint d'un autre
  board). L'enregistrement écrit la seule propriété du sprint choisi ; le brouillon non modifié se
  recale sur l'épinglage de ce sprint après relecture. Changer de sprint est bloqué tant que la
  sélection n'est ni enregistrée ni annulée ; un sprint disparu ramène au premier, et une sélection
  en cours pour lui est abandonnée sans rien écrire. Le journal nomme le sprint épinglé.
- La sélection gardée dans ce navigateur après un refus de droits vaut pour chaque sprint du board :
  la bannière réunit leurs Goals et **Oublier cette sélection** les efface tous.
- Un seul sprint, Kanban ou Scrum sans sprint actif : comportement inchangé.

## 0.36.3 — Déconnexion sans reste et refus avant l'envoi nommés

- Se déconnecter pendant un déplacement ou une modification de réglage n'y laisse plus de données
  locales du site : la déconnexion attend la fin de l'écriture déjà envoyée, n'envoie pas celles
  encore en attente, puis efface journal et board ; le board fermé n'écrit plus rien localement.
- Si le droit de modifier le board se perd pendant qu'un réglage partagé attend son tour, rien
  n'est envoyé : le board passe en lecture seule, les réglages de Jira sont relus et la
  modification locale disparaît (elle est défaite si Jira n'en porte aucun), et le journal indique
  que rien n'a été envoyé à Jira.
- Un épinglage Kanban refusé faute de droit de modifier le board est désormais journalisé
  (« Rien n'a été envoyé à Jira : il faut pouvoir modifier le board. ») ; l'avis est inchangé.
- Une étape de déplacement refusée avant l'envoi (board quitté ou rechargé) est journalisée
  « Rien n'a été envoyé à Jira : le board a changé avant l'envoi. » au lieu d'un échec ordinaire.
- Rattacher un ticket à un objectif du texte du sprint ne retire plus un objectif ajouté dans Jira
  depuis le chargement (par un collègue ou le Sprint Planning), ni les rattachements qui y mènent.

## 0.36.2 — Objectifs du sprint écrits sans perte

- Rattacher un ticket à un objectif du texte du sprint ne réécrit plus une propriété d'une version
  inconnue et conserve les champs ajoutés par une autre version, y compris dans chaque objectif.
- Si le rattachement du ticket a été modifié dans Jira depuis le chargement, rien n'est écrit :
  « Ce ticket a été modifié par quelqu'un d'autre depuis le chargement. Le board a été rechargé ;
  recommence si besoin. » Les rattachements des autres tickets restent fusionnés.
- Rattachement, épinglage et publication du Sprint Planning partagent une seule règle de mise à
  jour de la propriété ; l'horodatage est enregistré à la seconde.
- L'emplacement des Goals épinglés (propriété du sprint en Scrum, réglages du board en Kanban,
  indisponible sans sprint actif) est choisi en un seul endroit ; comportement inchangé.
- Déplacer un ticket (statut → objectif → rang), changer son Goal Atlassian (détacher → lier) et
  publier les réglages partagés suivent chacun une seule séquence d'écritures, réutilisable par un
  nouveau geste ; comportement, avis et journal inchangés.
- Chaque geste qui écrit dans Jira depuis un board (déplacement, rattachement, réglages partagés,
  épinglage, publication du Sprint Planning) attend la fin du précédent sur ce board ; une écriture
  préparée pour un board quitté n'est jamais envoyée. Avis et journal inchangés.
- Le contrat de mesure des lectures Jira (`LoadTrace`) rejoint `src/jira/` ; les tests vérifient
  désormais que `src/jira/` ne dépend jamais du métier et que seuls `AppModel`, `BoardModel` et
  `DiagnosticModel` construisent transport, clients Jira et journal. Comportement inchangé.
- Les messages entre Jira, la vue, le lanceur et le service worker sont déclarés une seule fois
  (`src/integration/messages.ts`) ; les copies imposées par les scripts sans import sont comparées
  à cette déclaration par les tests. Valeurs acceptées et refusées inchangées, sauf la clé du
  ticket à ouvrir, qui doit désormais être une chaîne de caractères.
- La déconnexion efface les données locales du site par une liste unique de propriétaires, comparée
  par les tests à la table des clés : un échec d'effacement n'empêche plus les autres. Le site
  connecté et la dernière adresse du lanceur ne sont plus effacés s'ils désignent un autre site ;
  en revanche, la dernière adresse du lanceur est désormais effacée quand elle désigne une page du
  site déconnecté qui n'est pas un board.
  Langue, interface et données des autres sites restent ; noms et formats des clés inchangés.
- Le journal des écritures (Diagnostic) garde désormais les textes de l'extension en clés du
  catalogue avec leurs paramètres : les nouvelles entrées suivent la langue choisie, y compris
  leur cible (« après ABC-1 ») et la cause d'une écriture en échec. Les anciennes entrées restent
  affichées comme avant, à deux exceptions près hors du français : les anciennes entrées
  « Transition « X » » sont désormais traduites en anglais et en espagnol, et, en espagnol, les
  étapes d'un Sprint Planning publié en partie sont traduites une à une (« texto de los
  objetivos » au lieu de « texto de objetivos »). Une version précédente accepte les nouvelles
  entrées, mais affiche vides leurs colonnes Cible et Détail produites par l'extension. Le métier ne produit plus aucune
  phrase (raisons typées, vérifiées par les tests) ; textes visibles en français inchangés.
- Les interrupteurs de la santé du sprint (masquée) et du diagnostic (actif) rejoignent celui du
  Sprint Planning dans `src/app/featureFlags.ts`, fixés à la compilation et identiques dans `dist/`
  et dans le paquet ; coupés, ils arrêtent aussi les modèles, pas seulement l'affichage.
  Comportement visible inchangé.

## 0.36.1 — Langue dans les préférences personnelles

- Le choix de la langue n'apparaît plus en tête de chaque onglet des réglages du board, partagés
  avec l'équipe : il reste dans **Site Jira → Préférences personnelles**.

## 0.36.0 — Plusieurs sprints actifs

- Les objectifs de tous les sprints actifs du board sont affichés ensemble, chacun préfixé du nom
  de son sprint. Un ticket peut être rattaché à l'objectif de n'importe lequel de ces sprints.
- Un sprint d'un autre board, remonté par un ticket partagé, est affiché après ceux du board et
  signalé par la couleur de son nom ; ses tickets restent affichés et comptés comme les autres.
- Nouveau filtre **Sprint**, présent dès que plusieurs sprints sont affichés : il ne garde que
  les tickets du sprint choisi, sans masquer d'objectif.

## 0.35.3 — Tickets reportés non marqués « ajout »

- Les tickets non terminés reportés au sprint suivant ne sont plus marqués « ajout » lorsque Jira
  date le démarrage de ce sprint quelques secondes avant d'écrire le report. Une entrée dans les
  2 minutes qui suivent le démarrage compte comme présente au démarrage.
- L'historique Sprint est lu par identifiant de sprint quand Jira le fournit : un sprint renommé
  ou un nom contenant une virgule ne fausse plus le marquage.

## 0.35.2 — Espagnol dans l'extension, le site et le manuel

- Interface espagnole complète, détectée pour les variantes espagnoles de Jira et disponible
  dans le choix personnel **Español**. Français et anglais restent disponibles ; les autres
  langues et les langues inconnues utilisent l'anglais.
- Formats de dates, nombres et pluriels espagnols ; contenus Jira inchangés. Reconnaissance
  des commandes natives espagnoles **Cerrar** et **Cambiar estado** dans les fenêtres Jira.
- Site, huit fiches du manuel et confidentialité en espagnol, avec navigation FR/EN/ES.
  Captures du board et promotions communes conservées.
- Paquet Chrome Store multilingue et fiche espagnole prêts à publier. Sprint Planning reste
  désactivé dans la distribution.

## 0.35.1 — Site, manuel et publication bilingues

- Site public disponible en français et en anglais, avec un sélecteur qui conserve la page
  consultée. L'accueil choisit la langue du navigateur au premier accès, puis mémorise le choix.
- Manuel en huit fiches dans chaque langue, recherche locale traduite et politique de confidentialité
  localisée. Les captures du board restent communes et inchangées.
- Kit Chrome Web Store réunissant le paquet bilingue, les textes FR/EN, les captures existantes,
  l'icône et les promotions communes. Sprint Planning reste désactivé dans le paquet Store.

## 0.35.0 — Interface en français et en anglais

- Détection de la langue Jira : français pour les variantes françaises, anglais pour les autres
  langues et lorsqu'aucune langue n'est connue.
- Choix personnel **Automatique — suivre Jira**, **Français** ou **English**, accessible dans
  **Site Jira → Préférences personnelles** et dans l'administration du board. Le choix est
  conservé dans ce navigateur, commun aux boards, sans modifier Jira ni les réglages de l'équipe.
- Traduction de l'interface, des aides, notifications et contrôles accessibles ; dates et nombres
  suivent la langue choisie. Les contenus Jira et les noms personnalisés restent intacts.
- Bascule immédiate conservant les saisies et brouillons en cours ; vérifications des deux langues,
  de la préférence locale et de la conservation du JQL. Sprint Planning garde son activation
  limitée aux builds locaux.

## 0.34.12 — Validation GitHub fiabilisée

- Chrome for Testing reçoit les droits de lecture et d'exécution nécessaires à ses processus
  sandboxés sur le runner Windows, pour éviter l'échec de navigation du contrôle du site.
- Le contrôle des réglages attend la fin du défilement avant d'ouvrir le menu d'une swimlane,
  puis utilise de vrais clics ; le défilement ne referme plus le menu juste après son ouverture.

## 0.34.11 — Retour Jira lié à la barre latérale

- Barre latérale repliée : le bouton Retour à Jira et son bandeau de remplacement disparaissent.
  Réafficher la barre restaure le bouton en bas de la navigation.
- Suppression de l'espace réservé au bandeau dans le board, le planning et les réglages ; manuel
  et contrôles de navigation actualisés.

## 0.34.10 — Bouton Jira plus discret

- Intégration du bouton compact, avec la nouvelle icône et une poignée séparée, pour tenir dans
  un espace libre de l'en-tête Jira.
- Placement jusqu'à 4 px des bords, déplacement au clavier et conservation de la position par site,
  y compris après redimensionnement ou zoom.
- Manuel actuel conservé et complété avec le placement du bouton ; rebranding et site préservés.

## 0.34.9 — Kit de publication du rebranding

- Cinq captures du mode de distribution régénérées sur le jeu de démonstration, avec une date
  de référence stable pour le sprint fictif et sans Sprint Planning.
- Icône Store 128 px avec dessin centré de 96 px et marges transparentes de 16 px, également
  incluse dans le paquet Chrome ; petites tailles conservées.
- Visuels promotionnels 440 × 280 et 1400 × 560 alignés sur la nouvelle marque, avec police locale
  et aperçu réel du board. Kit de fichiers regroupé pour la mise à jour de la fiche Store.

## 0.34.8 — Marque commune et guide par fiches

- Nouvelle icône du plugin alignée sur le site, dans toutes les tailles Chrome ; captures et
  promotion du Store actualisées avec cette marque.
- Manuel simplifié en huit fiches, présentées dans un mini-site avec recherche, navigation et
  mise en page adaptée au mobile, dans le style du site de présentation.
- Installation exclusivement depuis la fiche officielle Chrome Web Store ; références au dépôt
  privé, installation locale et informations de version techniques retirées du guide public.
- Vérification automatique de toutes les fiches, de la recherche et des liens d’installation.

## 0.34.7 — Site de présentation prêt pour GitHub Pages

- Site public avec nouvelle identité visuelle, police locale, animations au défilement,
  démonstration interactive des objectifs et de la Daily, et aperçus du plugin agrandissables.
- Parcours responsive, navigation clavier, pause des animations et respect de la réduction
  des mouvements ; démonstration fictive sans accès aux données Jira.
- Manuel complet généré en HTML, politique bilingue intégrée et archive statique autonome.
- Construction et contrôles dédiés ; workflow GitHub Pages déclenché manuellement depuis `main`.
  Aucune modification du fonctionnement de l'extension et aucun déploiement automatique.

## 0.34.6 — Manuel utilisateur complet

- Manuel réécrit à partir des fonctions de `main` 0.34.5 : installation Store ou locale,
  autorisation du site, ajout d'un board depuis Jira ou l'extension, utilisation et administration.
- Parcours détaillés pour les quatre onglets de réglages, avec les modalités d'enregistrement,
  les droits et la distinction entre préférences personnelles et réglages partagés.
- Précisions sur les sous-tâches, filtres, objectifs, aperçu JQL, Daily et diagnostic ; cinq
  captures conservées et Sprint Planning isolé dans une annexe réservée à la version locale.
- Aucun changement du comportement de l'extension.

## 0.34.5 — Préparation de la publication Chrome Web Store

- Fiche de publication, procédure de livraison et informations de confidentialité actualisées
  pour les fonctions réellement disponibles dans le paquet distribué.
- Captures Scrum, Kanban, swimlanes, couleurs et Daily renouvelées sur des données fictives,
  avec Sprint Planning désactivé à la compilation et son absence contrôlée avant chaque capture.
- Vignette promotionnelle 440 × 280 ajoutée pour la fiche Store.
- Génération des captures adaptée à Windows, macOS et Linux ; version affichée fournie au
  démarrage du banc et métadonnées des images conservées pour la préparation de la soumission.

## 0.34.4 — Défilement natif des formulaires de transition

- Fenêtres de transition conservées dans leur disposition Jira : dimensions, en-tête,
  boutons et défilement du formulaire ne sont plus réécrits par l'extension.
- Même comportement pour les formulaires classiques dans une iframe ; les menus disposent
  de tout l'espace natif et les fenêtres s'adaptent au redimensionnement via Jira.
- Contrôles sur formulaires longs modernes et classiques, sans saisie ni validation automatiques.

## 0.34.3 — Défilement natif des fiches Jira

- Fiche affichée avec le même espace disponible que dans Jira, sans réécriture de sa taille,
  de sa position ni de son défilement : en-tête et colonnes conservent leur disposition native.
- Menus hors de la fiche préservés, adaptation au redimensionnement et nouvelle détection
  lorsque Jira remplace le panneau après une édition.
- Régressions navigateur sur les deux colonnes longues, leur défilement indépendant et les
  formulaires de transition ; aucun accès à la session Jira réelle pour ces contrôles.

## 0.34.2 — Transition automatique vers un même statut

- Plusieurs transitions vers un même statut : première action disponible dans l'ordre Jira,
  sans configuration ni choix supplémentaire. Les statuts distincts gardent leurs zones de dépôt.
- Action annoncée au survol conservée au dépôt, puis revérifiée. Aucun remplacement ni nouvelle
  tentative si elle disparaît, change de destination ou échoue ; le board est actualisé.
- Formulaire Jira conservé si l'action retenue l'exige ; il reste à remplir et valider par l'utilisateur.

## 0.34.1 — Swimlanes par types et aide JQL pour les couleurs

- Retour aux swimlanes par types de tickets, avec objectifs prioritaires et groupe Default.
- Suppression des règles, aperçus et évaluations JQL des swimlanes ; récupération à la lecture
  des affectations par types conservées dans les réglages 0.34.0, sans écriture automatique.
- Validation stricte et autocomplétion Jira conservées pour les couleurs des cartes, avec blocage
  des requêtes invalides et conservation des brouillons en cas d'échec ou de conflit.

## 0.34.0 — Swimlanes JQL et saisie assistée

- Swimlanes définies par JQL : objectif visible prioritaire, première règle active correspondante,
  puis Default. Aperçu avant application, activation et masquage distincts, ordre modifiable.
- Migration explicite des groupes de types existants, avec conservation des noms, identifiants,
  ordre et visibilité. Sous-tâches classées individuellement, héritage de l'objectif conservé.
- Éditeur JQL partagé avec les couleurs : suggestions fournies par Jira, clavier, validation avant
  enregistrement et conservation du brouillon en cas d'erreur ou d'indisponibilité.
- Évaluation des couleurs et swimlanes regroupée sur les tickets du board, sans doublons de lecture.
  Classement incomplet signalé sans perdre les cartes ; notification refermable.
- Action « Retirer de l'objectif » : le ticket retrouve ensuite la destination déterminée par JQL.
  Tests métier, API, interface et parcours Chrome isolé ajoutés.

## 0.33.1 — Réglages des swimlanes réunis

- Types de tickets intégrés aux swimlanes : le groupe Default accueille les types sans swimlane
  dédiée et permet de les déplacer vers une autre ligne, par glissé ou par leur menu.
- Suppression du panneau séparé « Types de tickets » et introduction réduite à une phrase sur
  la priorité des objectifs.

## 0.33.0 — Objectifs prioritaires sur les swimlanes par type

- Les tickets des swimlanes RUN, OPS et autres types configurés peuvent rejoindre un objectif,
  en Scrum comme en Kanban. Leur objectif détermine leur ligne ; après détachement, ils reviennent
  dans la swimlane par défaut de leur type.
- Glisser-déposer entre objectifs et destination par défaut, avec réapparition temporaire de la
  ligne vide pour le retour. Les compteurs et les sous-tâches suivent ce classement.
- Administration clarifiée : les types définissent une destination par défaut, les objectifs
  restent prioritaires. Les types ignorés restent exclus et les réglages existants sont conservés.

## 0.32.3 — Retrait de l'heure de chargement

- L'en-tête n'affiche plus « Jira · HH:mm » ; seule l'actualisation en cours est signalée.

## 0.32.2 — En-tête recentré

- Retrait du bouton Réglages de l'en-tête ; accès conservé dans les menus du board et des swimlanes.
- Bouton Daily déplacé à droite des actions ; progression et objectifs atteints centrés entre
  le titre du sprint et les boutons.

## 0.32.1 — Sprint Planning réservé aux essais locaux

- Feature flag fixé à la compilation : Sprint Planning actif dans `dist/` via `build` ou `watch`,
  désactivé dans le ZIP produit par `package`.
- L'entrée, la navigation, les lectures et la publication du planning sont bloquées dans le paquet.
  La création du ZIP conserve le `dist/` local et ses fonctionnalités expérimentales.

## 0.32.0 — Atelier Sprint Planning

- Préparation des sprints futurs par objectifs texte : backlog filtrable, RAF consultatif, affectation
  par glisser-déposer ou au clavier, focus sur un objectif, capacité et synthèse copiable, sans timer.
- Brouillons locaux par sprint ; publication explicitement confirmée du texte, des tickets retenus
  et de leurs rattachements, sans Goals Atlassian ni démarrage du sprint.
- Relectures Jira, protection des modifications concurrentes, résultats partiels expliqués et tests
  métier, interface et Chrome isolé ajoutés.

## 0.31.2 — Navigation et en-tête allégés

- Retrait de l'entrée Réglages sous Sprint ; accès conservés dans l'en-tête et les menus du board.
- Retour à Jira ancré au pied de la barre latérale, ou au-dessus du contenu lorsqu'elle est repliée.
- Retrait des compteurs bloqués, ajoutés et dans Build de l'en-tête ; filtres rapides conservés.

## 0.31.1 — Retrait du signalement des bugs liés

- Suppression du bouton Bug dans les réglages des types et du badge de bugs liés sur les cartes.
- Retrait de la détection, du comptage et du réglage associé ; les anciens réglages restent lisibles.
- Les types Jira, leurs swimlanes, les blocages et les compteurs de sous-tâches sont conservés.

## 0.31.0 — Réglages du board repensés

- Réglages ouverts depuis le board (en-tête, barre latérale, menu du board, menu d'une swimlane),
  en onglets Board, Objectifs, Champs et Couleurs des cartes ; le bouton Administration laisse
  place au menu « Site Jira » (diagnostic, déconnexion) en pied de barre latérale.
- Onglet Board : Build et swimlanes par type rangés par glissé, renommés dans la liste (nom de
  Build compris), créés à la volée avec leur premier type ; types glissés d'un groupe à l'autre.
  Les objectifs se rangent toujours sur le board.
- Champs et règles de couleur des cartes réordonnés par glissé, avec aperçu de cartes du board.
  Chaque glissé a son équivalent clavier ou menu ; `verify:settings` les contrôle dans Chromium.
- Retirés : personnalisation des colonnes (noms, masquage, WIP : ceux de Jira s'appliquent) et
  labels marquant un ticket bloqué (seul le lien « est bloqué par » compte). Leurs valeurs restent
  dans la propriété du board pour les versions précédentes.

## 0.30.0 — Architecture et tests automatisés

- Chargement, déplacements et réglages/épinglage extraits de `BoardModel` en services testables.
- Introspection et décodage des Goals séparés du client ; étapes des fenêtres natives Jira explicites.
- Régressions sur lectures concurrentes, cache et pagination Goals, sérialisation et parcours natifs.
- Garde-fous de dépendances entre couches et validation automatique sur GitHub, jusqu'au paquet Chrome.
- API des vues, données enregistrées et périmètre des écritures Jira conservés.

## 0.29.3 — Documentation regroupée

- Six fichiers Markdown au lieu de dix, avec un index dans le README.
- Intégration Jira, contrats API, suivi de sécurité et travaux ouverts réunis dans le guide développeur.
- Manuel, consignes et fiche Store raccourcis ; liens corrigés. Aucun changement fonctionnel.

## 0.29.2 — Temps de chargement masqués

Retrait de l'indicateur et de sa fenêtre dans l'extension distribuée. Optimisations conservées ;
interface de diagnostic réservée au banc d'essai.

## 0.29.1 — Ouverture accélérée

Types déduits des tickets chargés, sans parcourir tout l'historique du board. Réglages des types
absents conservés ; recensement complet toujours disponible manuellement. Correction ciblant
les 6,77 s et 14 requêtes de découverte relevées sur un chargement de 9,54 s ; gain réel à mesurer.

## 0.29.0 — Diagnostic du chargement

Mesure des phases et lectures, données prêtes, affichage estimé après deux frames et fin de
synchronisation. Cinq rapports locaux copiables, sans contenu métier ; navigation Jira préalable
hors mesure. L'accès visuel a été retiré en 0.29.2.

## Versions précédentes

| Versions | Évolution principale |
|---|---|
| 0.28.0–0.28.2 | Bouton Jira déplaçable à la souris, au toucher et au clavier ; position locale par site, adaptation au viewport. Réinitialisation retirée en 0.28.1 ; contrôle Windows corrigé en 0.28.2. |
| 0.27.1 | Sources d'intégration regroupées, formulaire local et anciens alias de test retirés ; formulaires natifs Jira, paquet et documentation nettoyés. |
| 0.27.0 | Accueil à l'installation et permission du seul site Jira choisi. |
| 0.26.0–0.26.6 | Reconnaissance de l'onglet, bouton flottant, URL du board et retour à Jira ; texte du sprint par défaut pour les nouveaux Scrum. |
| 0.25.0 | Mode unique dans Jira, lanceur sans lecture de tickets ; identité et stockage conservés. |
| 0.24.0–0.24.4 | Kanban, sous-filtre, Goals épinglés au board, pagination et erreurs explicites ; swimlanes vides hors objectifs masquées, avis refermables, IntelliJ. |
| 0.23.0–0.23.1 | Swimlanes par groupes de types ; détection des tickets ajoutés en cours de sprint. |
| 0.22.0–0.22.7 | Réglages partagés à chaque modification, droit `canEdit`, épinglage et préparation du Store. |
| 0.20.0–0.21.2 | Daily avec minuteur et stock limité, présentation plein écran. |
| 0.19.x | Sous-tâches, Goals atteints, tickets limités au board, fiche et transition natives Jira. |
| 0.16.x–0.18.x | Dépôt par statut, choix de transition, erreurs de déplacement et recherche de boards. |

Les premières versions ont porté les règles du board, les Goals, les filtres et les contrôles
de sécurité. L'application macOS est abandonnée depuis septembre 2026.
