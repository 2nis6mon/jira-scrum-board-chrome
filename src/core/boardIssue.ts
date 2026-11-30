import type { JsonValue } from "../jira/json";
import {
  blockingIssues,
  carriedOverInto,
  estimate,
  isBlockedByLink,
  isFlagged,
  type JiraIssue,
  type JiraSprint,
  type JiraUser,
  lastStatusChange,
  sprintActivated,
  sprintScope,
} from "../jira/models";
import {
  type BoardConfiguration,
  type ColumnConfiguration,
  categoryForIssueType,
  type GoalSource,
  type IssueCategory,
  swimlaneOfType,
} from "./boardConfiguration";
import {
  type ColumnState,
  type ColumnStates,
  type StateTallies,
  tallyByState,
} from "./columnState";
import type { SprintGoal } from "./sprintGoals";

/**
 * Ticket qui en bloque un autre (lien Jira « est bloqué par »), tel que Jira le décrit dans le
 * lien : rien n'est demandé en plus.
 */
export interface Blocker {
  readonly key: string;
  readonly summary: string | null;
  readonly statusName: string | null;
  /** `new` | `indeterminate` | `done`, ou `null` si Jira ne l'a pas fourni. */
  readonly statusCategoryKey: string | null;
  readonly typeName: string | null;
}

/** Projet du bloquant, déduit de sa clé (`OPS-412` → `OPS`). */
export function blockerProjectKey(blocker: Blocker): string {
  return blocker.key.split("-").slice(0, -1).join("-");
}

/**
 * Sous-tâche d'un ticket du board. Elle n'a pas de carte : elle est repliée dans celle de son
 * parent, qui en montre l'avancement. Les sous-tâches ne se déplacent pas sur le board.
 */
export interface Subtask {
  readonly key: string;
  readonly summary: string | null;
  readonly statusName: string | null;
  /** Statut Jira : son état vient de sa colonne sur le board (`columnStates`). */
  readonly statusId: string | null;
  /** `new` | `indeterminate` | `done`, ou `null` si Jira ne l'a pas fourni. */
  readonly statusCategoryKey: string | null;
  /** Assigné, connu quand la sous-tâche figure parmi les tickets du sprint ; sinon `null`. */
  readonly assignee: JiraUser | null;
}

/**
 * Famille d'une carte, pour la mettre en évidence avec les siennes : la story elle-même, ou la
 * story d'une sous-tâche. Le parent d'une story (son epic) n'en fait pas partie.
 */
export function familyKey(issue: BoardIssue): string {
  const fields = issue.issue.fields;
  return fields.issuetype.subtask === true && fields.parent ? fields.parent.key : issue.issue.key;
}

/** Où se trouve un bloquant, pour la bulle de survol. */
export type BlockerLocation =
  /** Le bloquant est sur le board : sa colonne et son assigné sont connus. */
  | { kind: "onBoard"; columnName: string | null; assigneeName: string | null }
  /** Hors du board (autre sprint, autre projet) : seuls projet et type sont connus. */
  | { kind: "elsewhere"; projectKey: string; typeName: string | null };

/**
 * Ticket enrichi des informations calculées par l'application. Toutes les valeurs proviennent
 * de Jira ; celles qui ne peuvent pas être déterminées restent `null` plutôt que d'être estimées.
 */
export interface BoardIssue {
  readonly issue: JiraIssue;
  readonly category: IssueCategory;
  /** Destination sans objectif (héritée du parent pour une sous-tâche) ; `null` signifie Build. */
  readonly swimlaneId: string | null;
  readonly columnId: string | null;
  readonly goalId: string | null;
  readonly estimate: number | null;
  /** Bloqué par un lien Jira natif « est bloqué par » (seule source depuis 0.31.0). */
  readonly isBlocked: boolean;
  /** Tickets qui bloquent celui-ci, dans l'ordre des liens Jira. */
  readonly blockers: readonly Blocker[];
  /** Drapeau Jira (« Flagged »). Indépendant de `isBlocked` : c'est un signal à part. */
  readonly isFlagged: boolean;
  /**
   * Jours passés dans la colonne courante. `null` si Jira n'a fourni ni historique ni date de
   * création — aucune approximation n'est faite.
   */
  readonly daysInColumn: number | null;
  /** Date d'ajout du ticket au sprint, lue dans le changelog Jira. */
  readonly addedToSprintAt: Date | null;
  /**
   * Vrai si le ticket a rejoint le sprint APRÈS son démarrage. `null` quand l'information n'est
   * pas déterminable — on n'affiche alors rien.
   */
  readonly addedAfterSprintStart: boolean | null;
  /**
   * Vrai si le ticket est entré dans son sprint, un sprint du board, par report d'un sprint clos
   * (`carriedOverInto`). Faux sans historique exploitable, en Kanban et pour un sprint étranger.
   */
  readonly carriedOver: boolean;
  /** Sprint actif auquel le ticket est rattaché sur le board ; `null` en Kanban. */
  readonly sprintId: number | null;
  /** Sous-tâches du ticket, dans l'ordre de Jira. Vide pour une sous-tâche. */
  readonly subtasks: readonly Subtask[];
}

export function blockingKeys(issue: BoardIssue): string[] {
  return issue.blockers.map((blocker) => blocker.key);
}

export function browseUrl(siteOrigin: string, issueKey: string): string {
  return `${siteOrigin}/browse/${encodeURIComponent(issueKey)}`;
}

/** Avancement des sous-tâches d'un ticket, et ses incohérences avec la place du ticket. */
export interface SubtaskProgress {
  readonly total: number;
  readonly done: number;
  /** Sous-tâches rattachées à une colonne : terminées, puis en cours, puis à faire. */
  readonly segments: readonly { readonly subtask: Subtask; readonly state: ColumnState }[];
  /** Toutes les sous-tâches sont terminées alors que le ticket n'a pas atteint la dernière colonne. */
  readonly allDoneBeforeLastColumn: boolean;
  /** Ticket dans la dernière colonne alors que des sous-tâches restent ouvertes. */
  readonly openInLastColumn: readonly Subtask[];
}

const SEGMENT_ORDER: Record<ColumnState, number> = { done: 0, inProgress: 1, todo: 2 };

/**
 * État des sous-tâches par leurs colonnes, comme les tickets (`columnStates`). Une sous-tâche dont
 * le statut n'est dans aucune colonne visible est ignorée. `null` sans sous-tâche comptée.
 */
export function subtaskProgress(issue: BoardIssue, states: ColumnStates): SubtaskProgress | null {
  const segments = issue.subtasks
    .flatMap((subtask) => {
      const state = states.ofStatus(subtask.statusId);
      return state === null ? [] : [{ subtask, state }];
    })
    .sort((a, b) => SEGMENT_ORDER[a.state] - SEGMENT_ORDER[b.state]);
  if (segments.length === 0) return null;
  const done = segments.filter((segment) => segment.state === "done").length;
  const inLastColumn = states.ofColumn(issue.columnId) === "done";
  return {
    total: segments.length,
    done,
    segments,
    allDoneBeforeLastColumn: done === segments.length && !inLastColumn,
    openInLastColumn: inLastColumn
      ? segments.filter((segment) => segment.state !== "done").map((segment) => segment.subtask)
      : [],
  };
}

// ─── Avancement d'un objectif ────────────────────────────────────────────────

/** État factuel, sans notion inventée de « risque ». */
export type GoalProgressState = "empty" | "completed" | "inProgress";

/** Avancement d'un objectif, calculé sur les tickets qui lui sont rattachés. */
export interface GoalProgress {
  readonly goal: SprintGoal;
  /** Tickets rattachés dont le statut est dans une colonne visible : les autres sont ignorés. */
  readonly issues: readonly BoardIssue[];
  readonly total: number;
  readonly done: number;
  readonly remaining: number;
  readonly blocked: number;
  /** Story points totaux, ou `null` si aucun ticket n'est estimé. */
  readonly totalPoints: number | null;
  readonly donePoints: number | null;
  /** Progression en tickets. Les points sont un affichage complémentaire, jamais un substitut. */
  readonly completionRatio: number;
  readonly state: GoalProgressState;
  /** Répartition à faire, en cours, terminé, selon les colonnes. */
  readonly byState: StateTallies;
}

/** Ticket dont le statut est dans une colonne visible du board : les autres sont ignorés. */
export function isMapped(issue: BoardIssue, states: ColumnStates): boolean {
  return states.ofColumn(issue.columnId) !== null;
}

/** Avancement selon les colonnes ; un ticket sans colonne visible n'est pas compté. */
export function goalProgress(
  goal: SprintGoal,
  attached: readonly BoardIssue[],
  states: ColumnStates,
): GoalProgress {
  const issues = attached.filter((issue) => isMapped(issue, states));
  const total = issues.length;
  const doneIssues = issues.filter((issue) => states.ofColumn(issue.columnId) === "done");
  const done = doneIssues.length;
  const totalPoints = sumEstimates(issues);
  return {
    goal,
    issues,
    total,
    done,
    remaining: total - done,
    blocked: issues.filter((issue) => issue.isBlocked).length,
    totalPoints,
    donePoints: totalPoints === null ? null : (sumEstimates(doneIssues) ?? 0),
    completionRatio: total === 0 ? 0 : done / total,
    state: total === 0 ? "empty" : done === total ? "completed" : "inProgress",
    byState: tallyByState(
      issues,
      (issue) => states.ofColumn(issue.columnId),
      (issue) => issue.estimate,
    ),
  };
}

function sumEstimates(issues: readonly BoardIssue[]): number | null {
  const values = issues
    .map((issue) => issue.estimate)
    .filter((value): value is number => value !== null);
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
}

// ─── Photographie du board ───────────────────────────────────────────────────

/** Indicateurs du sprint. Uniquement des comptages sur les données Jira. */
export interface SprintMetrics {
  readonly totalIssues: number;
  readonly done: number;
  readonly inProgress: number;
  readonly toDo: number;
  readonly swimlaneCount: number;
  readonly blockedCount: number;
  readonly agingCount: number;
  readonly withoutGoalCount: number;
  readonly addedAfterStartCount: number;
  /** Tickets reportés du sprint précédent, tous sprints du board réunis (filtre « Reportés »). */
  readonly carriedOverCount: number;
  readonly totalPoints: number | null;
  readonly donePoints: number | null;
  readonly goalCount: number;
  readonly completionRatio: number;
  /** Répartition des tickets Scrum à faire, en cours, terminés, selon les colonnes. */
  readonly byState: StateTallies;
}

/** Photographie complète du board à un instant donné. */
export interface BoardSnapshot {
  /**
   * Sprint de référence : le premier sprint actif du board, ceux d'autres boards ensuite (dates,
   * titre, épinglage).
   */
  readonly sprint: JiraSprint | null;
  /**
   * Tous les sprints actifs : ceux du board, puis ceux d'autres boards remontés par un ticket
   * partagé (`isForeignSprint`). Le board affiche leurs tickets réunis.
   */
  readonly activeSprints: readonly JiraSprint[];
  readonly goals: readonly SprintGoal[];
  /**
   * Sprints dont les objectifs sont réunis : ceux du board, dans l'ordre d'affichage. Absent ou
   * vide : seul le sprint de référence porte des objectifs.
   */
  readonly goalSprintIds?: readonly number[];
  /** Sprint de chaque objectif du texte du sprint. Absent : celui du sprint de référence. */
  readonly goalSprintOf?: Readonly<Record<string, number>>;
  /**
   * Liens ticket → objectif tels que lus dans la propriété de chaque sprint réuni, par sprint,
   * avant toute réconciliation. Base du contrôle de conflit d'un rattachement. Un sprint dont la
   * propriété n'a pas pu être lue est absent.
   */
  readonly storedTextLinks?: Readonly<Record<number, Readonly<Record<string, string>>>>;
  /**
   * Identifiants des objectifs lus dans la propriété de chaque sprint réuni, par sprint, avant
   * toute réconciliation. Distingue, au rattachement, un objectif écarté par la réconciliation
   * (connu au chargement) d'un objectif ajouté depuis. Un sprint non lu est absent.
   */
  readonly storedTextGoalIds?: Readonly<Record<number, readonly string[]>>;
  /**
   * Propriété `sprintgoals.v1` brute lue pour chaque sprint réuni (`null` : aucune), avant toute
   * réconciliation : base de la zone protégée du renommage d'un objectif (13.1). Un sprint dont la
   * propriété n'a pas pu être lue est absent.
   */
  readonly storedGoalProperties?: Readonly<Record<number, JsonValue | null>>;
  /**
   * D'où viennent les objectifs AFFICHÉS : peut différer de la source configurée quand la
   * lecture des Goals Atlassian a échoué et que le board s'est rabattu sur le texte du sprint.
   * Un rattachement s'écrit là où l'objectif affiché existe.
   */
  readonly goalsOrigin: GoalSource;
  /** Tickets destinés à Build et tickets rattachés à un objectif, quel que soit leur type. */
  readonly goalIssues: readonly BoardIssue[];
  /** Tickets sans objectif dont le type prévoit une swimlane par défaut (`swimlaneId`). */
  readonly swimlaneIssues: readonly BoardIssue[];
  /** Ordre de lecture Jira avant répartition, conservé seulement en mémoire. */
  readonly issueOrder?: readonly string[];
  readonly syncedAt: Date;
  readonly currentUser: JiraUser | null;
  /** Vrai si la lecture des objectifs a échoué faute de droits Jira. */
  readonly goalsReadOnly: boolean;
  /**
   * Goals Atlassian épinglés au sprint de référence, tels que lus dans sa propriété. `null` si
   * cette propriété n'a pas pu être lue : l'épinglage n'est alors pas connu, ni modifiable.
   */
  readonly pinnedGoalIds: readonly string[] | null;
  /**
   * Goals épinglés gardés dans ce navigateur, affichés faute de sélection dans Jira pour ce sprint.
   * `null` : la sélection affichée est celle de Jira (ou il n'y en a aucune).
   */
  readonly localPinnedGoalIds: readonly string[] | null;
  /**
   * Goals Atlassian épinglés à chaque sprint réuni (`goalSprintIds`), tels que lus dans sa
   * propriété : base de l'épinglage du sprint choisi. Un sprint dont la propriété n'a pas pu être
   * lue est absent. Absent : seul le sprint de référence est connu (`pinnedGoalIds`).
   */
  readonly sprintPinnedGoalIds?: Readonly<Record<number, readonly string[]>>;
  /**
   * Goals épinglés gardés dans ce navigateur pour chaque sprint réuni, affichés faute de
   * sélection dans Jira pour ce sprint. Un sprint sans repli local est absent.
   */
  readonly sprintLocalPinnedGoalIds?: Readonly<Record<number, readonly string[]>>;
}

/**
 * Sprint d'un autre board, remonté par le filtre du board via un ticket partagé. Sans
 * `originBoardId`, rien ne le prouve : le sprint est considéré comme celui du board.
 */
export function isForeignSprint(sprint: JiraSprint, boardId: number): boolean {
  return sprint.originBoardId !== null && sprint.originBoardId !== boardId;
}

/**
 * Sprint dont la propriété reçoit le rattachement d'un ticket à un objectif du texte : celui du
 * ticket quand ses objectifs sont réunis sur le board, sinon le sprint de référence. Une seule
 * écriture, quel que soit le sprint de l'objectif visé.
 */
export function textLinkSprintId(snapshot: BoardSnapshot, issue: BoardIssue): number | null {
  const goalSprints = snapshot.goalSprintIds ?? [];
  if (issue.sprintId !== null && goalSprints.includes(issue.sprintId)) return issue.sprintId;
  return snapshot.sprint?.id ?? null;
}

/**
 * Objectifs du texte portés par un sprint, à conserver dans sa propriété, avec leur position dans
 * ce sprint (le board numérote à la suite ceux de tous les sprints réunis).
 */
export function goalsOfSprint(snapshot: BoardSnapshot, sprintId: number): SprintGoal[] {
  const owners = snapshot.goalSprintOf;
  if (!owners) return [...snapshot.goals];
  return snapshot.goals
    .filter((goal) => owners[goal.id] === sprintId)
    .sort((a, b) => a.position - b.position)
    .map((goal, position) => ({ ...goal, position }));
}

export function allIssues(snapshot: BoardSnapshot): BoardIssue[] {
  const issues = [...snapshot.goalIssues, ...snapshot.swimlaneIssues];
  if (!snapshot.issueOrder) return issues;
  const rank = new Map(snapshot.issueOrder.map((key, index) => [key, index]));
  return issues.sort(
    (a, b) =>
      (rank.get(a.issue.key) ?? Number.MAX_SAFE_INTEGER) -
      (rank.get(b.issue.key) ?? Number.MAX_SAFE_INTEGER),
  );
}

export function findIssue(snapshot: BoardSnapshot, key: string): BoardIssue | null {
  return allIssues(snapshot).find((issue) => issue.issue.key === key) ?? null;
}

/** Situe un bloquant : sur le board (colonne, assigné) ou ailleurs (projet, type). */
export function locateBlocker(
  snapshot: BoardSnapshot,
  blocker: Blocker,
  columns: readonly ColumnConfiguration[],
): BlockerLocation {
  const onBoard = findIssue(snapshot, blocker.key);
  if (!onBoard) {
    return {
      kind: "elsewhere",
      projectKey: blockerProjectKey(blocker),
      typeName: blocker.typeName,
    };
  }
  return {
    kind: "onBoard",
    columnName: columns.find((column) => column.id === onBoard.columnId)?.name ?? null,
    assigneeName: onBoard.issue.fields.assignee?.displayName ?? null,
  };
}

export function issuesWithoutGoal(snapshot: BoardSnapshot): BoardIssue[] {
  return snapshot.goalIssues.filter((issue) => issue.goalId === null);
}

export function snapshotGoalProgress(
  snapshot: BoardSnapshot,
  states: ColumnStates,
): GoalProgress[] {
  return [...snapshot.goals]
    .sort((a, b) => a.position - b.position)
    .map((goal) =>
      goalProgress(
        goal,
        snapshot.goalIssues.filter((issue) => issue.goalId === goal.id),
        states,
      ),
    );
}

/**
 * Indicateurs du sprint, états par colonnes. Les tickets sans colonne visible, que le board
 * n'affiche pas, ne sont comptés nulle part.
 */
export function sprintMetrics(
  snapshot: BoardSnapshot,
  agingThresholdDays: number,
  states: ColumnStates,
): SprintMetrics {
  const mapped = (issue: BoardIssue) => isMapped(issue, states);
  const stateOf = (issue: BoardIssue) => states.ofColumn(issue.columnId);
  const scrum = snapshot.goalIssues.filter(mapped);
  const everything = allIssues(snapshot).filter(mapped);
  const totalPoints = sumEstimates(scrum);
  const doneIssues = scrum.filter((issue) => stateOf(issue) === "done");
  const done = doneIssues.length;
  return {
    totalIssues: scrum.length,
    done,
    inProgress: scrum.filter((issue) => stateOf(issue) === "inProgress").length,
    toDo: scrum.filter((issue) => stateOf(issue) === "todo").length,
    swimlaneCount: snapshot.swimlaneIssues.filter(mapped).length,
    blockedCount: everything.filter((issue) => issue.isBlocked).length,
    agingCount: everything.filter(
      (issue) =>
        issue.daysInColumn !== null &&
        stateOf(issue) !== "done" &&
        issue.daysInColumn >= agingThresholdDays,
    ).length,
    withoutGoalCount: issuesWithoutGoal(snapshot).filter(mapped).length,
    addedAfterStartCount: everything.filter((issue) => issue.addedAfterSprintStart === true).length,
    carriedOverCount: everything.filter((issue) => issue.carriedOver).length,
    totalPoints,
    donePoints: totalPoints === null ? null : (sumEstimates(doneIssues) ?? 0),
    goalCount: snapshot.goals.length,
    completionRatio: scrum.length === 0 ? 0 : done / scrum.length,
    byState: tallyByState(scrum, stateOf, (issue) => issue.estimate),
  };
}

// ─── Assemblage ──────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/** Construit les tickets enrichis à partir des données Jira brutes. */
export function assembleBoardIssues(input: {
  issues: readonly JiraIssue[];
  configuration: BoardConfiguration;
  columns: readonly ColumnConfiguration[];
  /** Rattachement ticket → objectif, clé = clé Jira du ticket. */
  links: Readonly<Record<string, string>>;
  sprint?: JiraSprint | null;
  /** Sous-tâches présentes parmi les tickets du sprint, par clé : leur assigné en vient. */
  subtaskIssues?: ReadonlyMap<string, JiraIssue>;
  /**
   * Swimlane par défaut de ces tickets (une sous-tâche suit celle de son parent). Absent : celle
   * de leur type.
   */
  swimlaneId?: string | null;
  now?: Date;
}): BoardIssue[] {
  const { configuration } = input;
  const subtaskIssues = input.subtaskIssues ?? new Map<string, JiraIssue>();
  const now = input.now ?? new Date();
  const sprint = input.sprint ?? null;

  const columnByStatus = new Map<string, string>();
  for (const column of input.columns) {
    for (const statusId of column.statusIds) columnByStatus.set(statusId, column.id);
  }

  return input.issues.map((issue): BoardIssue => {
    const fields = issue.fields;

    const since = (issue.changelog ? lastStatusChange(issue.changelog) : null) ?? fields.created;
    const daysInColumn =
      since === null ? null : Math.floor((now.getTime() - since.getTime()) / DAY_MS);

    // Périmètre : le ticket était-il dans le sprint à son démarrage (`sprintScope`) ? Sans
    // historique, on ne sait pas : `null`, rien n'est affiché.
    let addedToSprintAt: Date | null = null;
    let addedAfterSprintStart: boolean | null = null;
    const activated = sprint ? sprintActivated(sprint) : null;
    if (sprint && activated && issue.changelog) {
      const scope = sprintScope({
        changelog: issue.changelog,
        sprintId: sprint.id,
        sprintName: sprint.name,
        startedAt: activated,
        created: fields.created,
      });
      addedToSprintAt = scope.enteredAt;
      addedAfterSprintStart = scope.inSprintAtStart === null ? null : !scope.inSprintAtStart;
    }
    // Report : seulement dans un sprint du board, d'après l'historique et les sprints clos lus
    // avec le ticket.
    const carriedOver =
      sprint !== null &&
      !isForeignSprint(sprint, configuration.boardId) &&
      carriedOverInto({
        changelog: issue.changelog,
        closedSprints: fields.closedSprints,
        sprintId: sprint.id,
        sprintName: sprint.name,
        boardId: configuration.boardId,
      });

    const swimlaneId =
      input.swimlaneId !== undefined
        ? input.swimlaneId
        : (swimlaneOfType(configuration, fields.issuetype.id)?.id ?? null);
    return {
      issue,
      category:
        swimlaneId !== null ? "SWIMLANE" : categoryForIssueType(configuration, fields.issuetype.id),
      swimlaneId,
      columnId: columnByStatus.get(fields.status.id) ?? null,
      goalId: input.links[issue.key] ?? null,
      estimate: estimate(fields, configuration.estimationFieldId),
      isBlocked: isBlockedByLink(fields),
      blockers: blockingIssues(fields).map((ref) => ({
        key: ref.key,
        summary: ref.summary,
        statusName: ref.status?.name ?? null,
        statusCategoryKey: ref.status?.statusCategory?.key ?? null,
        typeName: ref.issuetype?.name ?? null,
      })),
      isFlagged: isFlagged(fields, configuration.flaggedFieldId),
      daysInColumn,
      addedToSprintAt,
      addedAfterSprintStart,
      carriedOver,
      sprintId: sprint?.id ?? null,
      subtasks: subtasksOf(issue, subtaskIssues),
    };
  });
}

/**
 * Sous-tâches d'un ticket : la liste complète que Jira joint au ticket (`subtasks`), complétée par
 * celles du sprint qui y manqueraient. Le statut et l'assigné viennent du ticket du sprint quand il
 * y est : c'est la lecture la plus complète.
 */
function subtasksOf(issue: JiraIssue, sprintSubtasks: ReadonlyMap<string, JiraIssue>): Subtask[] {
  if (issue.fields.issuetype.subtask === true) return [];
  const fromSprint = (key: string) => sprintSubtasks.get(key) ?? null;
  const listed = issue.fields.subtasks.map((ref): Subtask => {
    const full = fromSprint(ref.key);
    const status = full?.fields.status ?? ref.status;
    return {
      key: ref.key,
      summary: full?.fields.summary ?? ref.summary,
      statusName: status?.name ?? null,
      statusId: status?.id ?? null,
      statusCategoryKey: status?.statusCategory?.key ?? null,
      assignee: full?.fields.assignee ?? null,
    };
  });
  const known = new Set(listed.map((subtask) => subtask.key));
  const missing = [...sprintSubtasks.values()]
    .filter((sub) => sub.fields.parent?.key === issue.key && !known.has(sub.key))
    .map(
      (sub): Subtask => ({
        key: sub.key,
        summary: sub.fields.summary,
        statusName: sub.fields.status.name,
        statusId: sub.fields.status.id,
        statusCategoryKey: sub.fields.status.statusCategory?.key ?? null,
        assignee: sub.fields.assignee,
      }),
    );
  return [...listed, ...missing];
}
