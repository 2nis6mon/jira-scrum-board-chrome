import { flaggedFieldId, goalsFieldId, type JiraClient } from "../jira/client";
import { JiraError } from "../jira/errors";
import type { JsonValue } from "../jira/json";
import type { LoadPhase, LoadTrace } from "../jira/loadTrace";
import type { JiraIssue, JiraIssueType, JiraSprint, JiraUser } from "../jira/models";
import { parseBoardUrl } from "../jira/site";
import { SPRINT_PROPERTY_KEYS } from "../jira/writes";
import {
  type BoardConfiguration,
  buildConfiguration,
  displayedCardFields,
  type GoalSource,
  mergeConfiguration,
  swimlaneOfType,
} from "./boardConfiguration";
import {
  assembleBoardIssues,
  type BoardIssue,
  type BoardSnapshot,
  isForeignSprint,
} from "./boardIssue";
import { cardFieldJiraId } from "./cardFields";
import { withObservedIssueTypes } from "./issueTypeDiscovery";
import { CoreError, type GoalsWarning } from "./reasons";
import {
  assignGoalColors,
  decodeSprintGoalDocument,
  goalColorName,
  reconcileSprintsGoals,
  type SprintGoal,
  type SprintGoalDocument,
} from "./sprintGoals";

/** Lectures Jira dont la synchronisation a besoin. `JiraClient` les fournit toutes. */
export type BoardReader = Pick<
  JiraClient,
  | "site"
  | "boardStructure"
  | "statuses"
  | "fields"
  | "sprints"
  | "sprintIssues"
  | "boardIssues"
  | "sprintProperty"
>;

// ─── Détection du board ──────────────────────────────────────────────────────

export type BoardSetupProblem =
  | { kind: "unrecognizedUrl" }
  | { kind: "siteMismatch"; expected: string; found: string };

/** Adresse de board refusée ; l'application en produit le message et la suggestion. */
export class BoardSetupError extends Error {
  readonly problem: BoardSetupProblem;

  constructor(problem: BoardSetupProblem) {
    super(problem.kind);
    this.name = "BoardSetupError";
    this.problem = problem;
  }
}

/**
 * Analyse l'URL puis lit la structure du board. Les types déjà connus sont conservés ; les
 * tickets affichés les compléteront lors de la synchronisation, sans lire tout le backlog.
 */
export async function detectBoard(
  reader: BoardReader,
  urlText: string,
  existing: BoardConfiguration | null,
  trace?: LoadTrace,
): Promise<BoardConfiguration> {
  const parsed = parseBoardUrl(urlText);
  if (!parsed) throw new BoardSetupError({ kind: "unrecognizedUrl" });
  if (parsed.site.origin !== reader.site.origin) {
    throw new BoardSetupError({
      kind: "siteMismatch",
      expected: reader.site.host,
      found: parsed.site.host,
    });
  }
  return readBoardStructure(reader, parsed.boardId, existing, false, trace);
}

/** Relit colonnes, statuts, types et champs depuis Jira, en gardant les réglages locaux. */
export async function refreshBoardStructure(
  reader: BoardReader,
  boardId: number,
  existing: BoardConfiguration | null,
  trace?: LoadTrace,
): Promise<BoardConfiguration> {
  return readBoardStructure(reader, boardId, existing, true, trace);
}

async function readBoardStructure(
  reader: BoardReader,
  boardId: number,
  existing: BoardConfiguration | null,
  discoverAllTypes: boolean,
  trace?: LoadTrace,
): Promise<BoardConfiguration> {
  const saved =
    existing?.boardId === boardId && existing.siteOrigin === reader.site.origin ? existing : null;
  const board = await measure(trace, "structure", () => reader.boardStructure(boardId));

  // Statuts et champs servent à qualifier les colonnes et à repérer les champs : leur absence
  // dégrade la configuration sans empêcher le board de s'afficher.
  const statuses = await measure(trace, "statuses", () => reader.statuses()).catch(() => []);
  const allFields = await measure(trace, "fields", () => reader.fields()).catch(() => []);
  const issueTypes = discoverAllTypes
    ? await measure(trace, "types", () =>
        discoverIssueTypes(
          reader,
          boardId,
          board.boardType === "kanban" ? board.kanbanSubQuery : null,
        ),
      )
    : (saved?.issueTypes ?? []).map((type) => ({ ...type, subtask: false }));

  const fresh = buildConfiguration({
    board,
    siteOrigin: reader.site.origin,
    statuses,
    issueTypes,
    estimationFieldName:
      allFields.find((field) => field.id === board.estimationFieldId)?.name ?? null,
    goalsFieldId: goalsFieldId(allFields),
    flaggedFieldId: flaggedFieldId(allFields),
  });
  return mergeConfiguration(fresh, saved);
}

/** Types de tickets réellement présents sur le board. Seuls le type et le statut sont lus. */
async function discoverIssueTypes(
  reader: BoardReader,
  boardId: number,
  jql: string | null,
): Promise<JiraIssueType[]> {
  const issues = await reader.boardIssues(boardId, jql, {
    estimationFieldId: null,
    includeChangelog: false,
    onlyFields: ["issuetype", "status"],
  });
  return observedIssueTypes(issues);
}

// ─── Photographie du sprint ──────────────────────────────────────────────────

/**
 * Lecture des objectifs en mode « Goals Atlassian » (API GraphQL). Fournie à part : elle ne
 * dépend pas du REST, et son échec déclenche un repli explicite sur le texte du sprint.
 */
export interface AtlassianGoalsLoader {
  load(input: {
    pinnedGoalIds: readonly string[];
    issues: readonly JiraIssue[];
    configuration: BoardConfiguration;
  }): Promise<{
    goals: SprintGoal[];
    links: Record<string, string>;
    warnings?: readonly GoalsWarning[];
  }>;
}

/** Pourquoi le board s'est rabattu sur le texte du sprint ; le texte est produit par l'application. */
export type GoalsIssue =
  /** Mode Goals Atlassian sans lecteur de Goals. */
  | { readonly kind: "unavailable" }
  /** La lecture des Goals a échoué : `error` en est la cause. */
  | { readonly kind: "failed"; readonly error: unknown };

export interface SyncResult {
  readonly snapshot: BoardSnapshot;
  /** Types observés avant tout filtrage métier, y compris ceux ignorés dans l'affichage. */
  readonly discoveredIssueTypes: readonly JiraIssueType[];
  /** Propriété d'entité du sprint de référence, telle que lue dans Jira. */
  readonly document: SprintGoalDocument | null;
  /**
   * Pourquoi les Goals Atlassian n'ont pas pu être lus, quand le board s'est rabattu sur le
   * texte du sprint. `null` si tout s'est passé comme configuré.
   */
  readonly goalsIssue: GoalsIssue | null;
  /** Lectures partielles des Goals Atlassian : le board s'affiche, il y manque quelque chose. */
  readonly goalsWarnings: readonly GoalsWarning[];
  /** Couleurs des objectifs à mémoriser localement (jamais écrites dans Jira). */
  readonly goalColorIndex: Record<string, number>;
}

/**
 * Lit dans Jira tout ce que le board affiche : sprints actifs, leurs tickets, les objectifs.
 * Aucune écriture. Jira est la source de vérité : rien n'est complété ni estimé localement.
 */
export async function loadSnapshot(input: {
  reader: BoardReader;
  configuration: BoardConfiguration;
  currentUser: JiraUser | null;
  goalsLoader: AtlassianGoalsLoader | null;
  now?: Date;
  trace?: LoadTrace;
  /** Rend les types disponibles même si une lecture complémentaire échoue ensuite. */
  onIssueTypesDiscovered?: (types: readonly JiraIssueType[]) => void | Promise<void>;
}): Promise<SyncResult> {
  const { reader, trace } = input;
  let { configuration } = input;
  const now = input.now ?? new Date();
  if (configuration.boardType === "kanban") return loadKanbanSnapshot({ ...input, now });

  // Le board montre les sprints ACTIFS, tous ensemble. Aucun autre sprint n'est consultable.
  const candidateSprints = (
    await measure(trace, "sprints", () => reader.sprints(configuration.boardId, ["active"]))
  )
    .filter((sprint) => sprint.state === "active")
    .sort((a, b) => (a.startDate?.getTime() ?? 0) - (b.startDate?.getTime() ?? 0));

  if (candidateSprints.length === 0) {
    return measureSync(trace, "assemble", () => ({
      snapshot: emptySnapshot(now, input.currentUser),
      discoveredIssueTypes: [],
      document: null,
      goalsIssue: null,
      goalsWarnings: [],
      goalColorIndex: { ...configuration.goalColorIndex },
    }));
  }

  const extraFieldIds = [
    configuration.goalsFieldId,
    configuration.flaggedFieldId,
    ...displayedCardFields(configuration).map(cardFieldJiraId),
  ].filter((id): id is string => id !== null);

  // Tickets du sprint RETENUS PAR LE FILTRE DU BOARD, comme sur le board Jira : un sprint peut
  // mêler les tickets de plusieurs boards (sprint partagé, ou sprint d'un autre board qui contient
  // un de nos tickets). Un sprint actif sans aucun ticket du board n'est pas affiché ; si aucun
  // n'en a, le premier reste (sprint qui vient de démarrer, vide).
  const read: { sprint: JiraSprint; issues: JiraIssue[] }[] = [];
  for (const candidate of candidateSprints) {
    read.push({
      sprint: candidate,
      issues: await measure(trace, "issues", () =>
        reader.sprintIssues(configuration.boardId, candidate.id, {
          estimationFieldId: configuration.estimationFieldId,
          includeChangelog: true,
          // Sprints clos du ticket : distinguent un report d'un retour depuis le backlog.
          extraFieldIds: [...extraFieldIds, "closedSprints"],
        }),
      ),
    });
  }
  const withIssues = read.filter((entry) => entry.issues.length > 0);
  const kept = withIssues.length > 0 ? withIssues : read.slice(0, 1);
  // Sprints du board d'abord, puis ceux d'autres boards : chaque groupe garde l'ordre de démarrage.
  const foreign = (entry: { sprint: JiraSprint }) =>
    isForeignSprint(entry.sprint, configuration.boardId);
  const shown = [...kept.filter((entry) => !foreign(entry)), ...kept.filter(foreign)];
  const activeSprints = shown.map((entry) => entry.sprint);
  // Premier sprint affiché : celui dont la propriété porte l'épinglage des Goals.
  const sprint = activeSprints[0] as JiraSprint;
  // Objectifs réunis : ceux des sprints du board ; à défaut, ceux du sprint de référence.
  const ownSprints = activeSprints.filter(
    (candidate) => !isForeignSprint(candidate, configuration.boardId),
  );
  const goalSprints = ownSprints.length > 0 ? ownSprints : [sprint];

  // Un ticket peut appartenir à plusieurs sprints : on garde sa première apparition (un sprint du
  // board passe avant un autre board), et avec elle le sprint qui date son entrée de périmètre.
  const seenKeys = new Set<string>();
  const issuesBySprint = shown.map((entry) => ({
    sprint: entry.sprint,
    issues: entry.issues.filter((issue) => {
      if (seenKeys.has(issue.key)) return false;
      seenKeys.add(issue.key);
      return true;
    }),
  }));
  const sprintIssues = issuesBySprint.flatMap((entry) => entry.issues);
  const discoveredIssueTypes = observedIssueTypes(sprintIssues);
  configuration = measureSync(trace, "types", () =>
    withObservedIssueTypes(configuration, discoveredIssueTypes),
  );
  await input.onIssueTypesDiscovered?.(discoveredIssueTypes);

  // Propriété d'entité de chaque sprint réuni : épinglage des Goals, et liens du mode texte.
  let goalsReadOnly = false;
  // Une mesure par lecture : l'échec d'une propriété reste visible dans la trace de chargement.
  const documents = await Promise.all(
    goalSprints.map(async (goalSprint) => {
      try {
        const value = await measure(trace, "goalSettings", () =>
          reader.sprintProperty(goalSprint.id, SPRINT_PROPERTY_KEYS.goals),
        );
        return {
          known: true,
          raw: value,
          document: value === null ? null : decodeSprintGoalDocument(value),
        };
      } catch (error) {
        if (!(error instanceof JiraError)) throw error;
        if (error.info.kind === "forbidden") goalsReadOnly = true;
        return { known: false, raw: null, document: null };
      }
    }),
  );
  const reference = documents[0] ?? { known: false, document: null };
  const document: SprintGoalDocument | null = reference.document;
  const pinnedGoalIds: readonly string[] | null = reference.known
    ? (document?.atlassianGoalIds ?? [])
    : null;
  const storedTextLinks: Record<number, Record<string, string>> = {};
  const storedTextGoalIds: Record<number, string[]> = {};
  // Valeur brute lue : base de la zone protégée d'un renommage depuis le board (13.1).
  const storedGoalProperties: Record<number, JsonValue | null> = {};
  goalSprints.forEach((goalSprint, index) => {
    const entry = documents[index];
    if (!entry?.known) return;
    storedGoalProperties[goalSprint.id] = entry.raw;
    storedTextLinks[goalSprint.id] = { ...(entry.document?.links ?? {}) };
    storedTextGoalIds[goalSprint.id] = (entry.document?.goals ?? []).map((goal) => goal.id);
  });
  // Épinglage lu de chaque sprint réuni : base de l'épinglage du sprint choisi.
  const sprintPinnedGoalIds: Record<number, readonly string[]> = {};
  goalSprints.forEach((goalSprint, index) => {
    const entry = documents[index];
    if (entry?.known) sprintPinnedGoalIds[goalSprint.id] = entry.document?.atlassianGoalIds ?? [];
  });
  const sprintOfIssue = new Map(
    issuesBySprint.flatMap((entry) => entry.issues.map((issue) => [issue.key, entry.sprint.id])),
  );
  const textGoals = () =>
    reconcileSprintsGoals(
      goalSprints.map((goalSprint, index) => ({
        sprintId: goalSprint.id,
        nativeGoalText: goalSprint.goal,
        document: documents[index]?.document ?? null,
      })),
      (issueKey) => sprintOfIssue.get(issueKey) ?? null,
    );
  let goalSprintOf: Record<string, number> | undefined;

  let goals: SprintGoal[];
  let links: Record<string, string>;
  let goalsIssue: GoalsIssue | null = null;
  let goalsOrigin: GoalSource = "sprintText";
  let goalsWarnings: readonly GoalsWarning[] = [];

  // La sélection enregistrée dans Jira fait foi ; à défaut, celle gardée dans ce navigateur quand
  // Jira a refusé de l'enregistrer.
  // Repli local par sprint réuni : affiché tant que Jira n'a aucune sélection pour ce sprint.
  const sprintLocalPinnedGoalIds: Record<number, readonly string[]> = {};
  for (const goalSprint of goalSprints) {
    const localPins = configuration.localPinnedGoalIds[String(goalSprint.id)] ?? [];
    if ((sprintPinnedGoalIds[goalSprint.id] ?? []).length === 0 && localPins.length > 0) {
      sprintLocalPinnedGoalIds[goalSprint.id] = [...localPins];
    }
  }
  const localPinnedGoalIds = sprintLocalPinnedGoalIds[sprint.id] ?? null;
  // Épinglage effectif de chaque sprint : celui de Jira, à défaut celui de ce navigateur.
  const effectivePins = goalSprints.flatMap(
    (goalSprint) =>
      sprintLocalPinnedGoalIds[goalSprint.id] ?? sprintPinnedGoalIds[goalSprint.id] ?? [],
  );

  if (configuration.goalSource === "atlassianGoals" && input.goalsLoader) {
    const goalsLoader = input.goalsLoader;
    try {
      const resolved = await measure(trace, "goals", () =>
        goalsLoader.load({
          pinnedGoalIds: [...new Set(effectivePins)],
          issues: sprintIssues,
          configuration,
        }),
      );
      goals = resolved.goals;
      links = resolved.links;
      goalsWarnings = resolved.warnings ?? [];
      goalsOrigin = "atlassianGoals";
    } catch (error) {
      // Repli explicite sur le champ texte, sans masquer la cause.
      goalsIssue = { kind: "failed", error };
      ({ goals, links, goalSprintOf } = measureSync(trace, "goals", textGoals));
    }
  } else {
    if (configuration.goalSource === "atlassianGoals") {
      goalsIssue = { kind: "unavailable" };
    }
    ({ goals, links, goalSprintOf } = measureSync(trace, "goals", textGoals));
  }

  return measureSync(trace, "assemble", () => {
    const { goalIssues, swimlaneIssues } = assembleSnapshotIssues({
      configuration,
      issuesBySprint,
      links,
      now,
    });

    // Couleurs des objectifs : locales, stables d'un sprint à l'autre.
    const goalColorIndex = assignGoalColors(
      goals.map((goal) => goal.id),
      configuration.goalColorIndex,
    );
    const coloredGoals = goals.map((goal) => ({
      ...goal,
      color: goalColorName(goalColorIndex[goal.id] ?? 0),
    }));

    return {
      snapshot: {
        sprint,
        activeSprints,
        goals: coloredGoals,
        goalSprintIds: goalSprints.map((goalSprint) => goalSprint.id),
        ...(goalSprintOf ? { goalSprintOf } : {}),
        storedTextLinks,
        storedTextGoalIds,
        storedGoalProperties,
        goalsOrigin,
        goalIssues,
        swimlaneIssues,
        issueOrder: sprintIssues.map((issue) => issue.key),
        syncedAt: now,
        currentUser: input.currentUser,
        goalsReadOnly,
        pinnedGoalIds,
        localPinnedGoalIds: goalsOrigin === "atlassianGoals" ? localPinnedGoalIds : null,
        sprintPinnedGoalIds,
        ...(goalsOrigin === "atlassianGoals" && Object.keys(sprintLocalPinnedGoalIds).length > 0
          ? { sprintLocalPinnedGoalIds }
          : {}),
      },
      discoveredIssueTypes,
      document,
      goalsIssue,
      goalsWarnings,
      goalColorIndex,
    };
  });
}

/**
 * Kanban : périmètre du board et sous-filtre natif, sans sprint ni propriété de sprint.
 * Les tickets terminés restent soumis au filtre Jira, sans date de coupure inventée ici.
 */
async function loadKanbanSnapshot(input: {
  reader: BoardReader;
  configuration: BoardConfiguration;
  currentUser: JiraUser | null;
  goalsLoader: AtlassianGoalsLoader | null;
  now: Date;
  trace?: LoadTrace;
  onIssueTypesDiscovered?: (types: readonly JiraIssueType[]) => void | Promise<void>;
}): Promise<SyncResult> {
  const { reader, now, trace } = input;
  let { configuration } = input;
  const extraFieldIds = [
    configuration.goalsFieldId,
    configuration.flaggedFieldId,
    ...displayedCardFields(configuration).map(cardFieldJiraId),
  ].filter((id): id is string => id !== null);
  // Jira applique le périmètre natif et ses statuts mappés. La structure locale peut dater :
  // un nouveau statut reste conservé, avec columnId=null et l'alerte de colonne non reconnue.
  const issues = await measure(trace, "issues", () =>
    reader.boardIssues(configuration.boardId, configuration.kanbanSubQuery, {
      estimationFieldId: configuration.estimationFieldId,
      includeChangelog: true,
      extraFieldIds,
    }),
  );
  const discoveredIssueTypes = observedIssueTypes(issues);
  configuration = measureSync(trace, "types", () =>
    withObservedIssueTypes(configuration, discoveredIssueTypes),
  );
  await input.onIssueTypesDiscovered?.(discoveredIssueTypes);
  if (!input.goalsLoader) {
    throw new CoreError({ code: "kanbanGoalsUnavailable" });
  }
  const goalsLoader = input.goalsLoader;
  let resolved: Awaited<ReturnType<AtlassianGoalsLoader["load"]>>;
  try {
    resolved = await measure(trace, "goals", () =>
      goalsLoader.load({
        pinnedGoalIds: configuration.boardPinnedGoalIds,
        issues,
        configuration,
      }),
    );
  } catch (error) {
    // Sans texte de sprint, un repli vide classerait à tort tous les tickets dans Build.
    if (error instanceof JiraError && error.isAuthenticationFailure) throw error;
    throw new CoreError({ code: "kanbanGoalsFailed", error });
  }
  return measureSync(trace, "assemble", () => {
    const { goalIssues, swimlaneIssues } = assembleSnapshotIssues({
      configuration,
      issuesBySprint: [{ sprint: null, issues }],
      links: resolved.links,
      now,
    });
    const goalColorIndex = assignGoalColors(
      resolved.goals.map((goal) => goal.id),
      configuration.goalColorIndex,
    );
    return {
      snapshot: {
        sprint: null,
        activeSprints: [],
        goals: resolved.goals.map((goal) => ({
          ...goal,
          color: goalColorName(goalColorIndex[goal.id] ?? 0),
        })),
        goalsOrigin: "atlassianGoals",
        goalIssues,
        swimlaneIssues,
        issueOrder: issues.map((issue) => issue.key),
        syncedAt: now,
        currentUser: input.currentUser,
        goalsReadOnly: false,
        pinnedGoalIds: [...configuration.boardPinnedGoalIds],
        localPinnedGoalIds: null,
      },
      discoveredIssueTypes,
      document: null,
      goalsIssue: null,
      goalsWarnings: resolved.warnings ?? [],
      goalColorIndex,
    };
  });
}

function observedIssueTypes(issues: readonly JiraIssue[]): JiraIssueType[] {
  const types = new Map<string, JiraIssueType>();
  for (const issue of issues) types.set(issue.fields.issuetype.id, issue.fields.issuetype);
  return [...types.values()];
}

/** L'instrumentation reste facultative ; les lectures et leurs erreurs gardent leur ordre. */
function measure<T>(trace: LoadTrace | undefined, phase: LoadPhase, work: () => Promise<T>) {
  return trace ? trace.measure(phase, work) : work();
}

function measureSync<T>(trace: LoadTrace | undefined, phase: LoadPhase, work: () => T) {
  return trace ? trace.measureSync(phase, work) : work();
}

/** Assemblage identique pour les deux modes ; seul Scrum date les entrées dans un sprint. */
function assembleSnapshotIssues(input: {
  configuration: BoardConfiguration;
  issuesBySprint: readonly { sprint: JiraSprint | null; issues: readonly JiraIssue[] }[];
  links: Record<string, string>;
  now: Date;
}): { goalIssues: BoardIssue[]; swimlaneIssues: BoardIssue[] } {
  const { configuration, issuesBySprint, links, now } = input;
  const sprintIssues = issuesBySprint.flatMap((entry) => entry.issues);
  const types = new Map(configuration.issueTypes.map((type) => [type.id, type.category]));
  const categoryOf = (issue: JiraIssue) => types.get(issue.fields.issuetype.id) ?? "GOAL";

  // Sous-tâches : elles gardent leur carte, mais suivent leur story. Sans Goal propre, elles prennent
  // celui de leur parent ; quand le parent est sur le board, son type détermine aussi leur
  // destination par défaut. Un rattachement propre reste prioritaire.
  const families = subtaskFamilies(sprintIssues, links);
  const goalLinks = { ...links, ...families.inheritedLinks };
  const ownerOf = (issue: JiraIssue) => families.parentOf.get(issue.key) ?? issue;
  const blockOf = (issue: JiraIssue) => categoryOf(ownerOf(issue));
  const swimlaneOf = (issue: JiraIssue) =>
    swimlaneOfType(configuration, ownerOf(issue).fields.issuetype.id)?.id ?? null;

  // Chaque ticket est daté par rapport à SON sprint, pas par rapport au premier : « ajouté en
  // cours de sprint » reste juste avec plusieurs sprints actifs.
  const goalIssues: BoardIssue[] = [];
  const swimlaneIssues: BoardIssue[] = [];
  for (const entry of issuesBySprint) {
    goalIssues.push(
      ...assembleBoardIssues({
        issues: entry.issues.filter((issue) => blockOf(issue) === "GOAL"),
        configuration,
        columns: configuration.columns,
        links: goalLinks,
        sprint: entry.sprint,
        subtaskIssues: families.subtaskIssues,
        swimlaneId: null,
        now,
      }),
    );
    for (const swimlane of configuration.ticketSwimlanes) {
      const assembled = assembleBoardIssues({
        issues: entry.issues.filter(
          (issue) => blockOf(issue) === "SWIMLANE" && swimlaneOf(issue) === swimlane.id,
        ),
        configuration,
        columns: configuration.columns,
        links: goalLinks,
        sprint: entry.sprint,
        subtaskIssues: families.subtaskIssues,
        swimlaneId: swimlane.id,
        now,
      });
      // Le type garde sa destination par défaut pour un futur détachement ; seul le
      // rattachement décide si le ticket participe actuellement aux objectifs.
      goalIssues.push(...assembled.filter((issue) => issue.goalId !== null));
      swimlaneIssues.push(...assembled.filter((issue) => issue.goalId === null));
    }
  }

  // Plusieurs destinations par défaut peuvent alimenter un même objectif : leur regroupement
  // conserve le rang fourni par Jira, sans placer artificiellement un type avant les autres.
  const rank = new Map(sprintIssues.map((issue, index) => [issue.key, index]));
  goalIssues.sort((a, b) => (rank.get(a.issue.key) ?? 0) - (rank.get(b.issue.key) ?? 0));
  return { goalIssues, swimlaneIssues };
}

/**
 * Familles des sous-tâches du sprint. `parentOf` : parent de chaque sous-tâche quand il est un ticket
 * du sprint. `inheritedLinks` : Goal du parent pour chaque sous-tâche qui n'en a pas en propre.
 * `subtaskIssues` : les sous-tâches du sprint, par clé, pour l'avancement affiché sur leur parent.
 */
export function subtaskFamilies(
  sprintIssues: readonly JiraIssue[],
  links: Readonly<Record<string, string>>,
): {
  parentOf: ReadonlyMap<string, JiraIssue>;
  subtaskIssues: ReadonlyMap<string, JiraIssue>;
  inheritedLinks: Record<string, string>;
} {
  const isSubtask = (issue: JiraIssue) => issue.fields.issuetype.subtask === true;
  const parents = new Map(
    sprintIssues.filter((issue) => !isSubtask(issue)).map((issue) => [issue.key, issue]),
  );
  const parentOf = new Map<string, JiraIssue>();
  const subtaskIssues = new Map<string, JiraIssue>();
  const inheritedLinks: Record<string, string> = {};
  for (const issue of sprintIssues) {
    const parentKey = issue.fields.parent?.key;
    if (!isSubtask(issue) || parentKey === undefined) continue;
    subtaskIssues.set(issue.key, issue);
    const parent = parents.get(parentKey);
    if (parent) parentOf.set(issue.key, parent);
    // Un rattachement propre à la sous-tâche l'emporte toujours sur celui de son parent.
    if (links[issue.key] === undefined && links[parentKey] !== undefined)
      inheritedLinks[issue.key] = links[parentKey];
  }
  return { parentOf, subtaskIssues, inheritedLinks };
}

function emptySnapshot(now: Date, currentUser: JiraUser | null): BoardSnapshot {
  return {
    sprint: null,
    activeSprints: [],
    goals: [],
    goalsOrigin: "sprintText",
    goalIssues: [],
    swimlaneIssues: [],
    syncedAt: now,
    currentUser,
    goalsReadOnly: false,
    pinnedGoalIds: null,
    localPinnedGoalIds: null,
  };
}
