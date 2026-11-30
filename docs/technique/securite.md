# Sécurité

Consolidation de l'audit initial du 19 septembre 2026 (`c785ea0`) et des correctifs, sans nouvel audit
indépendant, test d'intrusion ni validation des workflows réels. Aucun serveur tiers ni télémétrie.
Autres références : [index technique](index.md).

## Permissions et frontières

| Permission / frontière | Restriction |
|---|---|
| Hôtes | HTTPS `*.atlassian.net` ; permission du site demandée au clic, aucune accordée d'office |
| `storage`, `activeTab` | Stockage local ; adresse de l'onglet seulement au clic de l'icône |
| `scripting` | Bouton sur sites autorisés, vue sur URL marquée |
| `declarativeNetRequestWithHostAccess` | Règle de session retirant/remplaçant Origin uniquement sur POST de l'extension, `initiatorDomains: [id]`, URL exacte `\|https://<site>/gateway/api/graphql\|` ; jamais les pages web |
| CSP / ressources exposées | Scripts/styles locaux, `object-src 'none'`, connexions Atlassian ; `board.html`, `assets/*`, `icons/*` accessibles à `https://*.atlassian.net/*`, encadrement limité aux mêmes sites, aucun code distant |

Contrôles de parent/source décrits dans [l'intégration](integration-jira.md#integration-dans-la-page-jira).
Liens Goals : HTTPS sur domaines Atlassian validés, sans identifiants ni port ; images contrôlées,
avatars externes non téléchargés. Données rendues en texte Preact, liens externes `noopener noreferrer`.
Toute évolution de permission, hôte, écriture ou CSP, soumise à décision produit
([AGENTS.md](../../AGENTS.md)), actualise l'inventaire et les tests.

## Inventaire fermé des écritures

[`writes.ts`](../../src/jira/writes.ts) est la référence exhaustive des écritures du transport de l'extension.

| ID | Opération / contrat | Geste |
|---|---|---|
| E1 | `POST /rest/api/3/issue/{clé}/transitions`, seul `transition.id`, sans formulaire | Dépôt autre colonne / choix explicite |
| E2 | `PUT /rest/agile/1.0/issue/rank` | Dépôt avant/après un ticket ; tête/fin de swimlane depuis le menu d'une carte (même écriture, corps inchangé), board et Sprint Planning (sprint en préparation, depuis 0.48.0) |
| E3 | `goals_linkWorkItem` | Dépôt vers un Goal |
| E4 | `goals_unlinkWorkItem` | Retour dans la destination par défaut / changement de Goal |
| E5 | `PUT /rest/agile/1.0/sprint/{id}/properties/com.scrumboardmac.sprintgoals.v1` | Épinglage Scrum / lien en mode texte |
| E6 | `PUT /rest/agile/1.0/board/{id}/properties/com.scrumboardmac.boardsettings.v1` | Réglage explicite, dont épinglage Kanban |
| E7 | `PUT` puis `DELETE /rest/agile/1.0/sprint/{id}/properties/com.scrumboardmac.diagnostic` | Test demandé dans Diagnostic |
| E8 | `POST /rest/agile/1.0/sprint/{id}`, seul champ `goal` | Geste sur un objectif texte du planning, sprint futur et texte relus ; renommage d'un objectif texte du sprint en cours depuis le board (décision du 30/11/2026, 13.1), sprint relu actif et texte relu ; jamais de dates/état/nom |
| E9 | `POST /rest/agile/1.0/sprint/{id}/issue`, seul tableau `issues`, au plus 50 | Ticket du backlog ou d'un autre sprint futur posé dans le sprint en préparation, ou renvoyé de celui-ci vers un autre sprint futur ; jamais du RAF actif |
| E10 | `POST /rest/agile/1.0/backlog/issue`, seul tableau `issues`, au plus 50 | Ticket du sprint en préparation renvoyé au backlog. Jira le retire aussi d'un sprint actif : juste avant, le sprint futur et sa présence dans ce sprint sont relus et un ticket d'un sprint actif est refusé ; relecture du sprint pour confirmer |
| E11 | `PUT /rest/agile/1.0/issue/{clé}/estimation?boardId={id}`, seul `value` (nombre de 0 à 10 000, en chaîne) ; champ d'estimation du board | Estimation saisie sur la carte d'un ticket du planning (sprint en préparation ou source), champ personnalisé seulement (pas le temps estimé) ; estimation et champ relus avant (`GET …/estimation?boardId=`), rien n'est écrit s'ils ont changé ; relue après pour confirmer. Contrat vérifié dans l'OpenAPI de Jira Software le 02/11/2026 (Jira l'applique même hors de l'écran du ticket ; 403 sans droit de modifier le ticket) |

E8 à E11 décrivent le planning en direct de l'Epic 8 (0.42.0, E11 en 0.46.0), actif dans le paquet depuis son activation (8.11, 0.54.0).
Depuis la story 13.1, E8 puis E5 renomment aussi un objectif texte du sprint en cours depuis le board,
sans ajout ni suppression d'objectif : même séquence que le planning, une tentative chacune, relues.

Une tentative par écriture POST/PUT/DELETE ; relecture après résultat incertain, jamais de succès
avant confirmation. Lectures rejouables seulement sur erreur transitoire. E1 relit statut/transitions ;
E3/E4 s'arrêtent si le détachement échoue, annoncent le succès partiel si seul le nouveau lien échoue,
sans rollback. E5/E6 appliquent les protections des [données persistantes](donnees.md) et les droits Jira.
Les réglages partagés, IDs de Goals et métadonnées d'auteur (nom/compte) sont visibles aux lecteurs
Jira de l'entité ; préférences personnelles exclues. Hors texte `goal` de E8, aucun champ natif de sprint/board n'est écrit ;
aucune création/suppression de ticket, modification de workflow, création de Goal, création, démarrage ou clôture
de sprint : clôture et démarrage passent par les fenêtres natives de Jira (voir [intégration](integration-jira.md)).
Les formulaires et fiches **Jira natifs** gardent les droits et actions de Jira : leurs requêtes et
saisies sont hors du transport et du journal de l'extension, qui ne les remplit ni ne les valide.

## Constats conservés

| ID | Constat et état |
|---|---|
| S1 | URL de Goal insuffisamment bornée : corrigé, domaines Atlassian validés et tests de liens |
| S2 | Réglages/JQL des collègues exécutés avec la session du lecteur : choix produit, `canEdit`, relecture/conflits ; filtre du board appliqué par l'API |
| S3 | Filtres rapides natifs : restriction syntaxique et filtrage local du board. Couleurs évaluées par identifiants déjà chargés, sans élargissement possible du périmètre |
| S4 | Session avec droits de l'utilisateur : risque structurel, inventaire borné côté extension ; fiche native conserve les droits Jira |
| S5 | CSP de connexion plus large que le site connecté : site contrôlé dans transport et plateforme |
| S6 | Auteur des réglages enregistré : choix assumé, visible aux lecteurs du board |
| S7 | Identité/distribution : clé privée ignorée, archive vérifiée ; compilation et publication distinctes |
| S8 | Origin GraphQL modifié : règle bornée à initiateur, méthode et URL exacte |
| S9 | Hébergement par un autre site Atlassian : corrigé, parent/origine/permission validés avant modèle |
| S10 | Transition voisine cliquée : correspondance unique nom/statut, sinon fiche rendue sans clic |
| S11 | Dépendance au DOM Jira : risque structurel, délais/repli visible/fixtures ; validation réelle nécessaire |
| S12 | Navigation étrangère/forgée : origine/source et identifiants contrôlés ; URL construite par l'hôte |
| S13 | Fenêtres natives de clôture/démarrage (Epic 8) : page backlog du board courant, adresse construite par l'hôte depuis sa propre page ; clic sur le seul bouton « Terminer/Démarrer le sprint » reconnu par son libellé fr/en/es, qui ouvre une fenêtre sans rien écrire ; autre langue ou bouton ambigu : page rendue à l'utilisateur. Essai réel 8.10 : clôture ouverte par repli (clic trop tôt), démarrage ouvert mais non isolé, popin laissée sur le board natif après « Start » ; corrigés en 0.50.3 (story 8.27), vérifiés sur le sandbox le 06/11/2026 (fenêtre de démarrage reconnue 12 s après le clic, popin refermée après « Start ») |
