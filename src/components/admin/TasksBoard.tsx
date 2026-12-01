"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AutoGrowTextarea } from "@/components/admin/AutoGrowTextarea";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import {
  PHONE_COUNTRY_CODES,
  createId,
  emptyBoard,
  deriveActivityStatusFromTasks,
  deriveTaskStatusFromSubtasks,
  formatMemberPhone,
  getActivityProgress,
  isActivityFullyComplete,
  normalizeItemStatus,
  normalizeVisibility,
  type Activity,
  type ActivityDateExtension,
  type Task,
  type Subtask,
  type BankPriority,
  type TaskBankItem,
  type TaskNote,
  type ReviewMessage,
  type ReviewResponseValue,
  type TaskStatus,
  type TasksBoard,
  type TasksBoardResponse,
  type TeamMember,
  type ItemVisibility,
  countPendingBankByMember,
  ideaBelongsToMemberBank,
  normalizeBankPriority,
  resolveBankItemOwnerId,
  sortActivitiesByPriority,
  sortBankItems,
} from "@/lib/tasks/types";
import {
  latestReviewResponse,
  reviewResponseLabel,
} from "@/lib/tasks/review-message";
import { TasksGantt } from "@/components/admin/TasksGantt";
import { TasksHistory } from "@/components/admin/TasksHistory";
import { TasksReports } from "@/components/admin/TasksReports";
import { AdminFooter } from "@/components/admin/AdminFooter";
import { TaskSemaphore } from "@/components/admin/AdminAlarms";
import { ReviewMessageModal } from "@/components/admin/ReviewMessageModal";
import { ReviewResponsePanel } from "@/components/admin/ReviewResponsePanel";
import { TasksAssistant } from "@/components/admin/TasksAssistant";
import { DeliveryUrlsModal } from "@/components/admin/DeliveryUrlsModal";
import {
  createEmptyPrivateSetup,
  PrivateItemSetupFields,
  validatePrivateSetup,
  type PrivateSetupValues,
} from "@/components/admin/PrivateItemSetupFields";
import { PrivateItemUnlockModal, type PrivateUnlockPayload } from "@/components/admin/PrivateItemUnlockModal";
import { PrivateLockedCard } from "@/components/admin/PrivateLockedCard";
import { PrivateLockButton } from "@/components/admin/PrivateLockButton";
import { usePrivateUnlock } from "@/hooks/usePrivateUnlock";
import type { PrivateItemType } from "@/lib/tasks/private-auth";
import { useToast } from "@/components/admin/AdminToast";
import { AdminLanguageSwitcher } from "@/components/admin/AdminLanguageSwitcher";
import { DragHandle } from "@/components/admin/DragHandle";
import { moveItemById } from "@/lib/reorder";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";
import { formatAdmin } from "@/lib/i18n/admin/helpers";
import { getTaskStatuses, getTaskStatusColors } from "@/lib/i18n/admin";

const DRAG_TASK_TYPE = "application/x-inspiralab-task-id";
const DRAG_SUBTASK_TYPE = "application/x-inspiralab-subtask-id";

const STATUS_STYLES: Record<TaskStatus, string> = {
  waiting: "bg-[#f3f3f3] text-[color:var(--muted)]",
  in_progress: "bg-[#fff1f4] text-[color:var(--accent)]",
  paused: "bg-[#eff6ff] text-[#2563eb]",
  pending_review: "bg-[#fef9c3] text-[#a16207]",
  done: "bg-[#e9f8ef] text-[#177245]",
};

function str(value: unknown) {
  return typeof value === "string" ? value : "";
}

function formatNoteDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function normalizeMember(member: Partial<TeamMember> & { id: string }): TeamMember {
  return {
    id: member.id,
    name: member.name || "",
    role: member.role || "",
    email: member.email || "",
    photo: member.photo || "",
    phoneCountryCode: member.phoneCountryCode || "+57",
    phone: (member.phone || "").replace(/\D/g, ""),
    createdAt: member.createdAt || "",
    accessRole: member.accessRole === "admin" ? "admin" : "member",
    canLogin: Boolean(member.canLogin),
    hasPassword: Boolean(member.hasPassword),
  };
}

function normalizeSubtask(subtask: Partial<Subtask> & { id: string }): Subtask {
  const status = normalizeItemStatus(subtask.status, subtask.done);
  return {
    id: subtask.id,
    title: subtask.title || "",
    objective: subtask.objective || "",
    status,
    done: status === "done",
    url: subtask.url || "",
  };
}

function normalizeTask(
  task: Partial<Task> & { id: string },
  activityId: string,
): Task {
  const status = normalizeItemStatus(task.status, task.done);
  return {
    id: task.id,
    activityId: task.activityId || activityId,
    title: task.title || "",
    objective: task.objective || "",
    status,
    done: status === "done",
    url: task.url || "",
    subtasks: (task.subtasks || []).map((subtask) =>
      normalizeSubtask({ ...subtask, id: subtask.id || createId("sub") }),
    ),
  };
}

function formatShortDate(value: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function normalizeActivity(activity: Partial<Activity> & { id: string }): Activity {
  const status = normalizeItemStatus(activity.status);
  return {
    id: activity.id,
    title: activity.title || "",
    objective: activity.objective || "",
    date: activity.date || "",
    finishedDate: activity.finishedDate || "",
    processUrl: activity.processUrl || "",
    deliverableUrl: activity.deliverableUrl || "",
    status,
    priority: normalizeBankPriority(activity.priority),
    assigneeIds: activity.assigneeIds || [],
    tasks: (activity.tasks || []).map((task) =>
      normalizeTask({ ...task, id: task.id || createId("task") }, activity.id),
    ),
    notes: Array.isArray(activity.notes)
      ? activity.notes.map((note) => ({
          id: note.id,
          text: note.text || "",
          createdAt: note.createdAt || "",
        }))
      : [],
    reviewMessages: Array.isArray(activity.reviewMessages)
      ? activity.reviewMessages.map((message) => ({
          id: message.id,
          recipientIds: message.recipientIds || [],
          recipientNames: message.recipientNames || [],
          body: message.body || "",
          url: message.url || "",
          fullText: message.fullText || "",
          createdAt: message.createdAt || "",
          channel: message.channel === "copied" ? "copied" : "whatsapp",
          response:
            message.response === "yes" ||
            message.response === "no" ||
            message.response === "pending" ||
            message.response === "call"
              ? message.response
              : null,
          responseAt: message.responseAt || "",
          responseBy: message.responseBy || "",
        }))
      : [],
    dateExtensions: Array.isArray(activity.dateExtensions)
      ? activity.dateExtensions.map((entry) => ({
          id: entry.id,
          previousDate: entry.previousDate || "",
          newDate: entry.newDate || "",
          reason: entry.reason || "",
          createdAt: entry.createdAt || "",
        }))
      : [],
    createdAt: activity.createdAt || "",
    updatedAt: activity.updatedAt || "",
    visibility: normalizeVisibility(activity.visibility),
    createdById: activity.createdById || "",
  };
}

function MemberAvatar({
  name,
  photo,
  size = "sm",
}: {
  name: string;
  photo?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "lg" ? "h-16 w-16" : size === "md" ? "h-12 w-12" : "h-8 w-8";
  const [broken, setBroken] = useState(false);
  const src = (photo || "").trim();
  const showImage = Boolean(src) && !broken;

  if (showImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={`${sizeClass} shrink-0 rounded-full object-cover`}
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[color:var(--mist)] text-sm font-semibold text-[color:var(--muted)]`}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

function BankCollaboratorPicker({
  members,
  selectedIds,
  onToggle,
  label,
  hint,
}: {
  members: TeamMember[];
  selectedIds: string[];
  onToggle: (memberId: string) => void;
  label: string;
  hint: string;
}) {
  if (!members.length) return null;
  return (
    <div className="space-y-2">
      <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">{label}</span>
      <p className="text-xs text-[color:var(--muted)]">{hint}</p>
      <div className="grid grid-cols-2 gap-2">
        {members.map((member) => {
          const active = selectedIds.includes(member.id);
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => onToggle(member.id)}
              className={`flex items-center gap-2 border px-3 py-2 text-left ${
                active
                  ? "border-[color:var(--accent)] bg-[#fff1f4]"
                  : "border-[color:var(--line)]"
              }`}
            >
              <MemberAvatar name={member.name} photo={member.photo} />
              <span className="text-sm font-semibold">{member.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RemovableAssigneeAvatar({
  member,
  canRemove,
  removeTitle,
  onRemove,
  size = "sm",
}: {
  member: { name: string; photo?: string };
  canRemove: boolean;
  removeTitle: string;
  onRemove: () => void;
  size?: "sm" | "md" | "lg";
}) {
  if (!canRemove) {
    return <MemberAvatar name={member.name} photo={member.photo} size={size} />;
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      className="group relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]"
      title={removeTitle}
      aria-label={removeTitle}
    >
      <MemberAvatar name={member.name} photo={member.photo} size={size} />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
        <span className="text-sm font-bold leading-none text-white">×</span>
      </span>
    </button>
  );
}

function bankPriorityClass(priority: BankPriority, filled: boolean) {
  if (priority === "urgent") {
    return filled
      ? "border-transparent bg-[#dc2626] text-white"
      : "border-[#dc2626] bg-white text-[#dc2626]";
  }
  if (priority === "low") {
    return filled
      ? "border-transparent bg-[#16a34a] text-white"
      : "border-[#16a34a] bg-white text-[#15803d]";
  }
  return filled
    ? "border-[#ca8a04] bg-[#facc15] text-[#1c1917]"
    : "border-[#ca8a04] bg-[#fef9c3] text-[#854d0e]";
}

const emptyMemberForm = {
  name: "",
  role: "",
  email: "",
  photo: "",
  phoneCountryCode: "+57",
  phone: "",
};

export function TasksBoard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { t, locale } = useAdminLanguage();
  const taskStatuses = useMemo(() => getTaskStatuses(t), [t]);
  const statusColors = useMemo(() => getTaskStatusColors(t), [t]);
  const [board, setBoard] = useState<TasksBoard>(emptyBoard());
  const pendingBoardRef = useRef<TasksBoard>(emptyBoard());
  const persistQueueRef = useRef(Promise.resolve(true));
  /** Sube en cada commit local; evita que load() tras un PUT pise ediciones más nuevas. */
  const boardEpochRef = useRef(0);
  /** Una recarga más nueva invalida la respuesta anterior. */
  const loadRequestRef = useRef(0);
  const bankDraftRef = useRef<{ notes: string; priority: BankPriority }>({
    notes: "",
    priority: "medium",
  });
  const editingBankDraftRef = useRef<{
    title: string;
    notes: string;
    priority: BankPriority;
    collaboratorIds: string[];
  }>({
    title: "",
    notes: "",
    priority: "medium",
    collaboratorIds: [],
  });
  const deletedIdsRef = useRef<{ activities: string[]; bank: string[] }>({ activities: [], bank: [] });
  const focusTargetRef = useRef<string | null>(null);
  const openedActivityQueryRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionName, setSessionName] = useState("");
  const [sessionMemberId, setSessionMemberId] = useState("");
  const [bankPendingCountByMemberOverride, setBankPendingCountByMemberOverride] = useState<
    Record<string, number> | null
  >(null);
  const [tab, setTab] = useState<"tasks" | "team">("tasks");
  const [viewMode, setViewMode] = useState<
    "list" | "gantt" | "reports" | "bank" | "history"
  >("list");
  const [selectedMemberId, setSelectedMemberId] = useState<string | "all">("all");
  const [selectedStatus, setSelectedStatus] = useState<TaskStatus | "all">("all");
  const [bankPriorityFilter, setBankPriorityFilter] = useState<BankPriority | "all">("all");
  const [activityPriorityFilter, setActivityPriorityFilter] = useState<BankPriority | "all">("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [bankTitle, setBankTitle] = useState("");
  const [bankNotes, setBankNotes] = useState("");
  const [bankOwnerId, setBankOwnerId] = useState("");
  const [bankPriority, setBankPriority] = useState<BankPriority>("medium");
  const [bankCollaboratorIds, setBankCollaboratorIds] = useState<string[]>([]);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [editingBankTitle, setEditingBankTitle] = useState("");
  const [editingBankNotes, setEditingBankNotes] = useState("");
  const [editingBankPriority, setEditingBankPriority] = useState<BankPriority>("medium");
  const [editingBankCollaboratorIds, setEditingBankCollaboratorIds] = useState<string[]>([]);
  bankDraftRef.current = { notes: bankNotes, priority: bankPriority };
  editingBankDraftRef.current = {
    title: editingBankTitle,
    notes: editingBankNotes,
    priority: editingBankPriority,
    collaboratorIds: editingBankCollaboratorIds,
  };
  const [viewingBankId, setViewingBankId] = useState<string | null>(null);
  const [convertingBankId, setConvertingBankId] = useState<string | null>(null);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);
  const [draggingSubtaskId, setDraggingSubtaskId] = useState<string | null>(null);
  const [dragOverSubtaskId, setDragOverSubtaskId] = useState<string | null>(null);
  const [editingAssigneesActivityId, setEditingAssigneesActivityId] = useState<string | null>(
    null,
  );
  const [completeActivityId, setCompleteActivityId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [notesOpenId, setNotesOpenId] = useState<string | null>(null);
  const [reviewModalActivityId, setReviewModalActivityId] = useState<string | null>(null);
  const [reviewHistoryOpenId, setReviewHistoryOpenId] = useState<string | null>(null);
  const [reviewRevert, setReviewRevert] = useState<{
    activityId: string;
    status: TaskStatus;
    tasks: Task[];
  } | null>(null);
  const [dateExtensionModal, setDateExtensionModal] = useState<{
    activityId: string;
    previousDate: string;
    newDate: string;
  } | null>(null);
  const [dateExtensionReason, setDateExtensionReason] = useState("");

  const [memberForm, setMemberForm] = useState(emptyMemberForm);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newObjective, setNewObjective] = useState("");
  const [newPriority, setNewPriority] = useState<BankPriority>("medium");
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newEndDate, setNewEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [newAssigneeIds, setNewAssigneeIds] = useState<string[]>([]);
  const [newFirstTask, setNewFirstTask] = useState("");
  const [newFirstTaskUrl, setNewFirstTaskUrl] = useState("");
  const [newFirstSubtask, setNewFirstSubtask] = useState("");
  const [newFirstSubtaskUrl, setNewFirstSubtaskUrl] = useState("");
  const [newTaskDraft, setNewTaskDraft] = useState<
    Record<string, { title: string; objective: string; url: string }>
  >(
    {},
  );
  const [newSubtaskDraft, setNewSubtaskDraft] = useState<
    Record<string, { title: string; objective: string; url: string }>
  >({});
  const [newVisibility, setNewVisibility] = useState<ItemVisibility>("public");
  const [newPrivateSetup, setNewPrivateSetup] = useState(() => createEmptyPrivateSetup());
  const [bankVisibility, setBankVisibility] = useState<ItemVisibility>("public");
  const [bankPrivateSetup, setBankPrivateSetup] = useState(() => createEmptyPrivateSetup());
  const [unlockTarget, setUnlockTarget] = useState<{
    itemType: PrivateItemType;
    itemId: string;
  } | null>(null);
  const { isUnlocked, markUnlocked, lockItem } = usePrivateUnlock();

  function isPrivateContentVisible(
    itemType: PrivateItemType,
    itemId: string,
    hasContent: boolean,
  ) {
    return isUnlocked(itemType, itemId) && hasContent;
  }

  function relockPrivateItem(itemType: PrivateItemType, itemId: string) {
    lockItem(itemType, itemId);
    if (itemType === "activity") {
      if (expandedActivityId === itemId) setExpandedActivityId(null);
      return;
    }
    if (editingBankId === itemId) cancelEditBankItem();
    if (viewingBankId === itemId) setViewingBankId(null);
  }

  function applyPrivateReveal(payload: PrivateUnlockPayload) {
    markUnlocked(payload.itemType, payload.itemId);
    const prev = pendingBoardRef.current;
    if (payload.itemType === "activity" && payload.activity) {
      commitBoard({
        ...prev,
        activities: prev.activities.map((activity) =>
          activity.id === payload.itemId ? payload.activity! : activity,
        ),
      });
      return;
    }
    if (payload.itemType === "bank" && payload.bankItem) {
      commitBoard({
        ...prev,
        bank: (prev.bank || []).map((item) =>
          item.id === payload.itemId ? payload.bankItem! : item,
        ),
      });
    }
  }

  function commitBoard(next: TasksBoard) {
    boardEpochRef.current += 1;
    pendingBoardRef.current = next;
    setBoard(next);
    return next;
  }

  /** Siempre leer mutaciones desde el ref (el state de React puede ir atrasado). */
  function getPendingActivity(activityId: string) {
    return pendingBoardRef.current.activities.find((item) => item.id === activityId);
  }

  const load = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    const epochAtStart = boardEpochRef.current;
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    let viewer = "";
    if (meRes.ok) {
      const me = (await meRes.json()) as {
        role?: string;
        name?: string | null;
        memberId?: string | null;
      };
      setIsAdmin(me.role === "admin");
      setSessionName((me.name || "").trim());
      viewer = (me.memberId || "").trim();
      setSessionMemberId(viewer);
    }
    if (!viewer && selectedMemberId !== "all") {
      viewer = selectedMemberId;
    }
    const tasksUrl = viewer
      ? `/api/tasks?viewer=${encodeURIComponent(viewer)}`
      : "/api/tasks";
    const tasksRes = await fetch(tasksUrl, { cache: "no-store" });
    if (tasksRes.ok) {
      // Una recarga que empezó antes de un guardado, o que ya fue reemplazada, no pisa el tablero.
      if (requestId !== loadRequestRef.current || boardEpochRef.current !== epochAtStart) {
        setLoading(false);
        return;
      }
      const data = (await tasksRes.json()) as TasksBoardResponse;
      const remoteBank = Array.isArray(data.bank)
        ? data.bank.map((item) => ({
            ...item,
            notes: typeof item.notes === "string" ? item.notes : "",
            visibility: normalizeVisibility(item.visibility),
            priority: normalizeBankPriority(item.priority),
            createdById: item.createdById || item.ownerId || "",
          }))
        : [];
      const localBank = pendingBoardRef.current.bank || [];
      const localActivities = pendingBoardRef.current.activities || [];
      const remoteActivities = (data.activities || []).map((activity) =>
        normalizeActivity({ ...activity, id: activity.id }),
      );
      const loaded: TasksBoard = {
        members: (data.members || []).map((member) => normalizeMember(member)),
        activities: remoteActivities.map((activity) => {
          const prev = localActivities.find((entry) => entry.id === activity.id);
          if (!prev) return activity;
          const redacted = activity.visibility === "private" && !activity.title.trim();
          const localTime = Date.parse(prev.updatedAt || "") || 0;
          const remoteTime = Date.parse(activity.updatedAt || "") || 0;
          if (localTime > remoteTime) {
            return {
              ...activity,
              priority: normalizeBankPriority(prev.priority),
              updatedAt: prev.updatedAt,
              ...(redacted
                ? {}
                : {
                    title: prev.title || activity.title,
                    objective: prev.objective || activity.objective,
                  }),
            };
          }
          return activity;
        }),
        bank: remoteBank.map((item) => {
          const prev = localBank.find((entry) => entry.id === item.id);
          if (!prev) return item;
          const redacted =
            item.visibility === "private" && !item.title.trim() && !item.notes.trim();
          if (redacted) return item;
          const localTime = Date.parse(prev.updatedAt || "") || 0;
          const remoteTime = Date.parse(item.updatedAt || "") || 0;
          if (localTime > remoteTime) {
            return {
              ...item,
              title: prev.title || item.title,
              notes: prev.notes || "",
              priority: normalizeBankPriority(prev.priority),
              updatedAt: prev.updatedAt,
            };
          }
          return item;
        }),
      };
      if (requestId !== loadRequestRef.current || boardEpochRef.current !== epochAtStart) {
        setLoading(false);
        return;
      }
      pendingBoardRef.current = loaded;
      setBoard(loaded);
      setBankPendingCountByMemberOverride(data.bankPendingCountByMember || null);
    }
    setLoading(false);
  }, [selectedMemberId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const activityId = searchParams.get("actividad");
    if (!activityId || loading) return;
    if (openedActivityQueryRef.current === activityId) return;
    const activity = board.activities.find((item) => item.id === activityId);
    openedActivityQueryRef.current = activityId;
    if (!activity) return;
    setTab("tasks");
    setViewMode(isActivityFullyComplete(activity) ? "history" : "list");
    setSelectedMemberId("all");
    setSelectedStatus("all");
    setActivityPriorityFilter("all");
    setExpandedActivityId(activityId);
    focusTargetRef.current = `activity-${activityId}`;
  }, [searchParams, loading, board.activities]);

  useEffect(() => {
    const targetId = focusTargetRef.current;
    if (!targetId) return;
    const node = document.getElementById(targetId);
    if (!node) return;
    focusTargetRef.current = null;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [viewMode, expandedActivityId, viewingBankId, selectedMemberId, loading]);

  const completedActivities = useMemo(
    () => board.activities.filter((activity) => isActivityFullyComplete(activity)),
    [board.activities],
  );

  const activeActivities = useMemo(
    () => board.activities.filter((activity) => !isActivityFullyComplete(activity)),
    [board.activities],
  );

  const activityPriorityBase = useMemo(() => {
    return activeActivities.filter((activity) => {
      const matchesMember =
        selectedMemberId === "all" ||
        (activity.assigneeIds || []).includes(selectedMemberId);
      const matchesStatus =
        selectedStatus === "all" || activity.status === selectedStatus;
      return matchesMember && matchesStatus;
    });
  }, [activeActivities, selectedMemberId, selectedStatus]);
  const activityPriorityCounts = useMemo(() => {
    const counts: Record<BankPriority | "all", number> = {
      all: activityPriorityBase.length,
      urgent: 0,
      medium: 0,
      low: 0,
    };
    for (const activity of activityPriorityBase) {
      counts[normalizeBankPriority(activity.priority)] += 1;
    }
    return counts;
  }, [activityPriorityBase]);
  const filteredActivities = useMemo(() => {
    const items =
      activityPriorityFilter === "all"
        ? activityPriorityBase
        : activityPriorityBase.filter(
            (activity) => normalizeBankPriority(activity.priority) === activityPriorityFilter,
          );
    return sortActivitiesByPriority(items);
  }, [activityPriorityBase, activityPriorityFilter]);

  const selectedMember =
    selectedMemberId === "all"
      ? null
      : board.members.find((member) => member.id === selectedMemberId) || null;

  const selectedStatusLabel =
    selectedStatus === "all"
      ? null
      : taskStatuses.find((item) => item.value === selectedStatus)?.label ||
        selectedStatus;

  const filteredBank = useMemo(() => {
    const items = board.bank || [];
    if (selectedMemberId === "all") return items;
    return items.filter((item) => ideaBelongsToMemberBank(item, selectedMemberId));
  }, [board.bank, selectedMemberId]);

  const pendingBankAll = useMemo(
    () => sortBankItems(filteredBank.filter((item) => !item.convertedActivityId)),
    [filteredBank],
  );
  const convertedBankAll = useMemo(
    () => sortBankItems(filteredBank.filter((item) => Boolean(item.convertedActivityId))),
    [filteredBank],
  );
  const matchesBankPriority = useCallback(
    (item: TaskBankItem) =>
      bankPriorityFilter === "all" ||
      normalizeBankPriority(item.priority) === bankPriorityFilter,
    [bankPriorityFilter],
  );
  const pendingBank = useMemo(
    () => pendingBankAll.filter(matchesBankPriority),
    [pendingBankAll, matchesBankPriority],
  );
  const convertedBank = useMemo(
    () => convertedBankAll.filter(matchesBankPriority),
    [convertedBankAll, matchesBankPriority],
  );
  const bankPriorityCounts = useMemo(() => {
    const counts: Record<BankPriority | "all", number> = {
      all: pendingBankAll.length,
      urgent: 0,
      medium: 0,
      low: 0,
    };
    for (const item of pendingBankAll) {
      counts[normalizeBankPriority(item.priority)] += 1;
    }
    return counts;
  }, [pendingBankAll]);
  /** Ideas pendientes del banco por integrante (para las tarjetas). */
  const pendingBankCountByMember = useMemo(() => {
    if (bankPendingCountByMemberOverride) return bankPendingCountByMemberOverride;
    return countPendingBankByMember(board.bank || [], board.members);
  }, [bankPendingCountByMemberOverride, board.bank, board.members]);
  const pendingBankTotal = useMemo(
    () => (board.bank || []).filter((item) => !item.convertedActivityId).length,
    [board.bank],
  );
  /** Actividades abiertas (no al 100 %) por integrante — para las tarjetas. */
  const activeActivityCountByMember = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const activity of activeActivities) {
      for (const id of activity.assigneeIds || []) {
        counts[id] = (counts[id] || 0) + 1;
      }
    }
    return counts;
  }, [activeActivities]);

  async function flushPersist(successMessage?: string) {
    const next = pendingBoardRef.current;
    const epochAtStart = boardEpochRef.current;
    const deleted = { ...deletedIdsRef.current };
    deletedIdsRef.current = { activities: [], bank: [] };
    setSaving(true);
    setStatusMsg("");
    const res = await fetch("/api/tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...next,
        _deletedActivityIds: deleted.activities,
        _deletedBankIds: deleted.bank,
      }),
    });
    setSaving(false);
    if (res.ok) {
      // Si hubo commits locales durante el PUT, no recargar: load() borraría esos cambios
      // del ref y el siguiente flush podría reescribir Supabase sin la tarea nueva.
      if (boardEpochRef.current === epochAtStart) {
        await load();
      }
      if (successMessage) {
        toast.success(successMessage);
      } else {
        setStatusMsg(t.common.saved);
        window.setTimeout(() => setStatusMsg(""), 1800);
      }
      return true;
    }
    const payload = (await res.json().catch(() => null)) as { error?: string } | null;
    const errorMsg = payload?.error || t.common.errorSave;
    setStatusMsg(errorMsg);
    toast.error(errorMsg);
    return false;
  }

  function schedulePersist(next: TasksBoard, successMessage?: string): Promise<boolean> {
    commitBoard(next);
    const queued = persistQueueRef.current.then(() => flushPersist(successMessage));
    persistQueueRef.current = queued.then(
      () => true,
      () => false,
    );
    return queued;
  }

  async function persist(next: TasksBoard, successMessage?: string) {
    return schedulePersist(next, successMessage);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function uploadMemberPhoto(file: File) {
    setUploadingPhoto(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(payload?.error || t.common.errorSave);
        return;
      }
      const data = (await res.json()) as { url: string };
      setMemberForm((p) => ({ ...emptyMemberForm, ...p, photo: data.url }));
      toast.success(t.tasks.toast.memberPhotoUpdated);
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function updateMemberPhoto(memberId: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      toast.error(payload?.error || t.common.errorSave);
      return;
    }
    const data = (await res.json()) as { url: string };
    const members = pendingBoardRef.current.members.map((member) =>
      member.id === memberId ? { ...member, photo: data.url } : member,
    );
    const ok = await persist(
      { ...pendingBoardRef.current, members },
      t.tasks.toast.memberPhotoUpdated,
    );
    if (ok && editingMemberId === memberId) {
      setMemberForm((prev) => ({ ...prev, photo: data.url }));
    }
  }

  async function saveMember(event: FormEvent) {
    event.preventDefault();
    if (!memberForm.name.trim()) {
      toast.error(t.tasks.toast.memberNameRequired);
      return;
    }
    if (!memberForm.photo) {
      toast.error(t.tasks.memberPhoto);
      return;
    }

    if (editingMemberId) {
      const members = pendingBoardRef.current.members.map((member) =>
        member.id === editingMemberId
          ? {
              ...member,
              name: memberForm.name.trim(),
              role: memberForm.role.trim(),
              email: memberForm.email.trim().toLowerCase(),
              photo: memberForm.photo,
              phoneCountryCode: memberForm.phoneCountryCode || "+57",
              phone: memberForm.phone.replace(/\D/g, ""),
            }
          : member,
      );
      const ok = await persist(
        { ...pendingBoardRef.current, members },
        t.tasks.toast.memberUpdated,
      );
      if (ok) {
        setMemberForm(emptyMemberForm);
        setEditingMemberId(null);
      }
      return;
    }

    const member: TeamMember = {
      id: createId("member"),
      name: memberForm.name.trim(),
      role: memberForm.role.trim(),
      email: memberForm.email.trim().toLowerCase(),
      photo: memberForm.photo,
      phoneCountryCode: memberForm.phoneCountryCode || "+57",
      phone: memberForm.phone.replace(/\D/g, ""),
      createdAt: new Date().toISOString(),
      accessRole: "member",
      canLogin: false,
      hasPassword: false,
    };
    const ok = await persist(
      { ...pendingBoardRef.current, members: [...pendingBoardRef.current.members, member] },
      t.tasks.toast.memberAdded,
    );
    if (ok) setMemberForm(emptyMemberForm);
  }

  function startEditMember(member: TeamMember) {
    setEditingMemberId(member.id);
    setMemberForm({
      name: member.name || "",
      role: member.role || "",
      email: member.email || "",
      photo: member.photo || "",
      phoneCountryCode: member.phoneCountryCode || "+57",
      phone: member.phone || "",
    });
  }

  function cancelEditMember() {
    setEditingMemberId(null);
    setMemberForm(emptyMemberForm);
  }

  async function removeMember(id: string) {
    if (!window.confirm(t.tasks.confirmDeleteMember)) return;
    const member = board.members.find((item) => item.id === id);
    const ok = await persist(
      {
        ...pendingBoardRef.current,
        members: pendingBoardRef.current.members.filter((m) => m.id !== id),
        activities: pendingBoardRef.current.activities.map((activity) => ({
          ...activity,
          assigneeIds: activity.assigneeIds.filter((assigneeId) => assigneeId !== id),
        })),
        bank: (pendingBoardRef.current.bank || [])
          .filter((item) => item.ownerId !== id)
          .map((item) => ({
            ...item,
            suggestedAssigneeIds: (item.suggestedAssigneeIds || []).filter(
              (assigneeId) => assigneeId !== id,
            ),
          })),
      },
      t.tasks.toast.memberDeleted,
    );
    if (ok) {
      if (selectedMemberId === id) setSelectedMemberId("all");
      if (editingMemberId === id) cancelEditMember();
    }
  }

  function openCreateModal() {
    const defaultAssignee =
      selectedMemberId !== "all" ? selectedMemberId : board.members[0]?.id || "";
    const start = new Date().toISOString().slice(0, 10);
    const end = new Date();
    end.setDate(end.getDate() + 7);
    setConvertingBankId(null);
    setNewAssigneeIds(defaultAssignee ? [defaultAssignee] : []);
    setNewTitle("");
    setNewObjective("");
    setNewPriority("medium");
    setNewDate(start);
    setNewEndDate(end.toISOString().slice(0, 10));
    setNewFirstTask("");
    setNewFirstTaskUrl("");
    setNewFirstSubtask("");
    setNewFirstSubtaskUrl("");
    resetNewPrivateForm();
    setShowCreateModal(true);
  }

  function toggleNewAssignee(memberId: string) {
    setNewAssigneeIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    );
  }

  function toggleActivityAssignee(activityId: string, memberId: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const current = activity.assigneeIds || [];
    const next = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];
    if (!next.length) {
      toast.error(t.tasks.toast.atLeastOneAssignee);
      return;
    }
    updateActivity(activityId, { assigneeIds: next }, t.tasks.toast.assignmentUpdated);
  }

  function resolveCreatorId(fallbackId: string) {
    return sessionMemberId || fallbackId;
  }

  function bankPriorityLabel(priority: BankPriority) {
    if (priority === "urgent") return t.tasks.bankPriorityUrgent;
    if (priority === "low") return t.tasks.bankPriorityLow;
    return t.tasks.bankPriorityMedium;
  }

  function printBankIdeas() {
    const pending = pendingBankAll;
    const converted = convertedBankAll;
    if (!pending.length && !converted.length) {
      toast.error(t.tasks.bankPrintEmpty);
      return;
    }

    const escapeHtml = (value: string) =>
      value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");

    const ideaIsOpen = (item: TaskBankItem) => {
      if (item.visibility !== "private") return true;
      return isPrivateContentVisible(
        "bank",
        item.id,
        Boolean(item.title.trim() || item.notes.trim()),
      );
    };

    const peopleLine = (item: TaskBankItem) => {
      const owner = board.members.find((member) => member.id === item.ownerId);
      const extras = (item.suggestedAssigneeIds || [])
        .filter((id) => id && id !== item.ownerId)
        .map((id) => board.members.find((member) => member.id === id)?.name)
        .filter((name): name is string => Boolean(name));
      const ownerLabel = owner?.name || t.tasks.bankNoOwner;
      const extra = extras.length ? ` · ${t.tasks.bankAlsoWith}: ${extras.join(", ")}` : "";
      return `${t.tasks.bankFor}: ${ownerLabel}${extra}`;
    };

    const ideaHtml = (item: TaskBankItem) => {
      const open = ideaIsOpen(item);
      const title = open ? item.title.trim() : t.tasks.privateIdea;
      const notes = open ? item.notes.trim() : "";
      const priority = normalizeBankPriority(item.priority);
      return `<article class="idea idea-${priority}">
        <p class="badge">${escapeHtml(bankPriorityLabel(priority))}</p>
        <h3>${escapeHtml(title)}</h3>
        ${notes ? `<p class="notes">${escapeHtml(notes)}</p>` : ""}
        <p class="meta">${escapeHtml(peopleLine(item))}</p>
      </article>`;
    };

    const groups = (["urgent", "medium", "low"] as const)
      .map((priority) => {
        const items = pending.filter((item) => normalizeBankPriority(item.priority) === priority);
        if (!items.length) return "";
        return `<h2 class="group-${priority}">${escapeHtml(bankPriorityLabel(priority))} (${items.length})</h2>${items.map(ideaHtml).join("")}`;
      })
      .join("");

    const convertedHtml = converted.length
      ? `<h2>${escapeHtml(t.tasks.bankConverted)} (${converted.length})</h2>${converted.map(ideaHtml).join("")}`
      : "";

    const scope = selectedMember
      ? `${t.tasks.bankFor}: ${selectedMember.name}`
      : t.tasks.filterAllTeam;
    const printedOn = new Date().toLocaleDateString(locale === "es" ? "es-CO" : "en-US", {
      dateStyle: "long",
    });

    const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.tasks.bankTitle)} — ${escapeHtml(scope)}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; margin: 0; padding: 28px; }
    h1 { font-size: 26px; margin: 0 0 4px; }
    .scope { margin: 0 0 20px; color: #555; font-family: Arial, Helvetica, sans-serif; font-size: 13px; }
    h2 { font-family: Arial, Helvetica, sans-serif; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; margin: 28px 0 8px; border-bottom: 1px solid #ddd; padding-bottom: 6px; }
    .idea { break-inside: avoid; padding: 12px 0 14px; border-bottom: 1px solid #eee; }
    .idea h3 { font-size: 16px; margin: 4px 0; }
    .badge { display: inline-block; font-family: Arial, Helvetica, sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; margin: 0; padding: 2px 8px; }
    .idea-urgent .badge { color: #fff; background: #dc2626; }
    .idea-medium .badge { color: #1c1917; background: #facc15; }
    .idea-low .badge { color: #fff; background: #16a34a; }
    h2.group-urgent { color: #dc2626; border-bottom-color: #dc2626; }
    h2.group-medium { color: #a16207; border-bottom-color: #eab308; }
    h2.group-low { color: #15803d; border-bottom-color: #16a34a; }
    .notes { white-space: pre-wrap; font-size: 14px; line-height: 1.45; margin: 6px 0; }
    .meta { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #555; margin: 6px 0 0; }
    @media print {
      body { padding: 0; }
      @page { margin: 14mm; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(t.tasks.bankTitle)}</h1>
  <p class="scope">${escapeHtml(scope)} · ${escapeHtml(printedOn)} · ${pending.length} ${escapeHtml(t.tasks.bankPending.toLowerCase())}</p>
  ${groups}
  ${convertedHtml}
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      URL.revokeObjectURL(url);
      toast.error(t.tasks.bankPrintBlocked);
      return;
    }
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        // La ventana queda abierta para imprimir a mano.
      }
    }, 400);
    window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    toast.success(t.tasks.bankPrintReady);
  }

  function toggleId(ids: string[], memberId: string) {
    return ids.includes(memberId) ? ids.filter((id) => id !== memberId) : [...ids, memberId];
  }

  function audienceIds(ownerId: string, collaboratorIds: string[]) {
    return Array.from(new Set([ownerId, ...collaboratorIds.filter((id) => id && id !== ownerId)]));
  }

  function resetNewPrivateForm() {
    setNewVisibility("public");
    setNewPrivateSetup(createEmptyPrivateSetup());
  }

  function resetBankPrivateForm() {
    setBankVisibility("public");
    setBankPrivateSetup(createEmptyPrivateSetup());
  }

  async function setupPrivateItem(
    itemType: PrivateItemType,
    itemId: string,
    values: PrivateSetupValues,
  ) {
    const res = await fetch("/api/tasks/private/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemType,
        itemId,
        pin: values.pin,
        questionKeys: values.questionKeys,
        answers: values.answers,
      }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      throw new Error(data?.error || t.tasks.toast.privateKeyError);
    }
  }

  async function copyPrivateItemAuth(
    fromType: PrivateItemType,
    fromId: string,
    toType: PrivateItemType,
    toId: string,
  ) {
    const res = await fetch("/api/tasks/private/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fromType, fromId, toType, toId }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      throw new Error(data?.error || t.tasks.toast.privateKeyError);
    }
  }

  async function createActivity(event: FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) {
      toast.error(t.tasks.toast.titleRequired);
      return;
    }
    if (!newAssigneeIds.length) {
      toast.error(t.tasks.toast.assigneeRequired);
      return;
    }
    if (!newEndDate) {
      toast.error(t.tasks.toast.endDateRequired);
      return;
    }
    if (newEndDate < newDate) {
      toast.error(t.tasks.toast.endBeforeStart);
      return;
    }

    const sourceBankItem = convertingBankId
      ? (board.bank || []).find((item) => item.id === convertingBankId)
      : null;
    const sourceBankPrivate = sourceBankItem?.visibility === "private";

    if (newVisibility === "private" && !sourceBankPrivate) {
      const validation = validatePrivateSetup(newPrivateSetup, t.private);
      if (validation) {
        toast.error(validation);
        return;
      }
    }

    const now = new Date().toISOString();
    const activityId = createId("activity");
    const tasks: Task[] = [];

    if (newFirstTask.trim()) {
      const taskId = createId("task");
      const subtasks: Subtask[] = newFirstSubtask.trim()
        ? [
            {
              id: createId("sub"),
              title: newFirstSubtask.trim(),
              objective: "",
              status: "waiting",
              done: false,
              url: newFirstSubtaskUrl.trim(),
            },
          ]
        : [];
      tasks.push({
        id: taskId,
        activityId,
        title: newFirstTask.trim(),
        objective: "",
        status: "waiting",
        done: false,
        url: newFirstTaskUrl.trim(),
        subtasks,
      });
    }

    const activity: Activity = {
      id: activityId,
      title: newTitle.trim(),
      objective: newObjective.trim(),
      date: newDate,
      finishedDate: newEndDate,
      processUrl: "",
      deliverableUrl: "",
      status: "waiting",
      priority: newPriority,
      assigneeIds: [...newAssigneeIds],
      tasks,
      notes: [],
      reviewMessages: [],
      dateExtensions: [],
      createdAt: now,
      updatedAt: now,
      visibility: newVisibility,
      createdById: resolveCreatorId(newAssigneeIds[0] || ""),
    };

    const nextBank =
      convertingBankId
        ? (pendingBoardRef.current.bank || []).map((item) =>
            item.id === convertingBankId
              ? {
                  ...item,
                  convertedActivityId: activityId,
                  updatedAt: now,
                }
              : item,
          )
        : pendingBoardRef.current.bank || [];

    const ok = await persist(
      {
        ...pendingBoardRef.current,
        activities: [activity, ...pendingBoardRef.current.activities],
        bank: nextBank,
      },
      convertingBankId
        ? t.tasks.toast.activityFromBank
        : t.tasks.toast.activityCreated,
    );
    if (ok) {
      if (activity.visibility === "private") {
        try {
          if (convertingBankId && sourceBankPrivate) {
            await copyPrivateItemAuth("bank", convertingBankId, "activity", activityId);
          } else {
            await setupPrivateItem("activity", activityId, newPrivateSetup);
          }
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : t.tasks.toast.privateKeyError,
          );
        }
      }
      resetNewPrivateForm();
      setShowCreateModal(false);
      setConvertingBankId(null);
      if (newAssigneeIds.length === 1) {
        setSelectedMemberId(newAssigneeIds[0]);
      }
      if (activity.tasks.length) setExpandedActivityId(activity.id);
    }
  }

  async function addBankItem(event: FormEvent) {
    event.preventDefault();
    const ownerId =
      selectedMemberId !== "all" ? selectedMemberId : bankOwnerId;
    if (!ownerId) {
      toast.error(t.tasks.toast.bankOwnerRequired);
      return;
    }
    if (!bankTitle.trim()) {
      toast.error(t.tasks.toast.bankTitleRequired);
      return;
    }
    if (bankVisibility === "private") {
      const validation = validatePrivateSetup(bankPrivateSetup, t.private);
      if (validation) {
        toast.error(validation);
        return;
      }
    }
    const now = new Date().toISOString();
    const draft = bankDraftRef.current;
    const item: TaskBankItem = {
      id: createId("bank"),
      title: bankTitle.trim(),
      notes: draft.notes.trim(),
      ownerId,
      suggestedAssigneeIds: audienceIds(ownerId, bankCollaboratorIds),
      priority: draft.priority,
      convertedActivityId: null,
      createdAt: now,
      updatedAt: now,
      visibility: bankVisibility,
      createdById: resolveCreatorId(ownerId),
    };
    const ok = await persist(
      { ...pendingBoardRef.current, bank: [item, ...(pendingBoardRef.current.bank || [])] },
      t.tasks.toast.bankIdeaAdded,
    );
    if (ok) {
      if (item.visibility === "private") {
        try {
          await setupPrivateItem("bank", item.id, bankPrivateSetup);
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : t.tasks.toast.privateKeyError,
          );
        }
      }
      resetBankPrivateForm();
      setBankTitle("");
      setBankNotes("");
      setBankPriority("medium");
      setBankCollaboratorIds([]);
    }
  }

  function startEditBankItem(item: TaskBankItem) {
    const collaboratorIds = (item.suggestedAssigneeIds || []).filter(
      (id) => id && id !== item.ownerId,
    );
    editingBankDraftRef.current = {
      title: item.title,
      notes: item.notes || "",
      priority: normalizeBankPriority(item.priority),
      collaboratorIds,
    };
    setViewingBankId(null);
    setEditingBankId(item.id);
    setEditingBankTitle(item.title);
    setEditingBankNotes(item.notes || "");
    setEditingBankPriority(normalizeBankPriority(item.priority));
    setEditingBankCollaboratorIds(collaboratorIds);
  }

  function cancelEditBankItem() {
    setEditingBankId(null);
    setEditingBankTitle("");
    setEditingBankNotes("");
    setEditingBankPriority("medium");
    setEditingBankCollaboratorIds([]);
  }

  async function saveBankItemEdit(id: string) {
    const draft = editingBankDraftRef.current;
    if (!draft.title.trim()) {
      toast.error(t.tasks.toast.bankTitleRequiredEdit);
      return;
    }
    const now = new Date().toISOString();
    const ok = await persist(
      {
        ...pendingBoardRef.current,
        bank: (pendingBoardRef.current.bank || []).map((item) =>
          item.id === id
            ? {
                ...item,
                title: draft.title.trim(),
                notes: draft.notes.trim(),
                priority: draft.priority,
                suggestedAssigneeIds: audienceIds(item.ownerId, draft.collaboratorIds),
                updatedAt: now,
              }
            : item,
        ),
      },
      t.tasks.toast.bankIdeaUpdated,
    );
    if (ok) cancelEditBankItem();
  }

  async function removeBankItem(id: string) {
    if (!window.confirm(t.tasks.confirmDeleteBank)) return;
    deletedIdsRef.current.bank.push(id);
    await persist(
      {
        ...pendingBoardRef.current,
        bank: (pendingBoardRef.current.bank || []).filter((item) => item.id !== id),
      },
      t.tasks.toast.bankIdeaDeleted,
    );
  }

  function startConvertBankItem(item: TaskBankItem) {
    const start = new Date().toISOString().slice(0, 10);
    const end = new Date();
    end.setDate(end.getDate() + 7);
    setConvertingBankId(item.id);
    setNewTitle(item.title);
    setNewObjective(item.notes || "");
    setNewPriority(normalizeBankPriority(item.priority));
    setNewAssigneeIds(
      item.suggestedAssigneeIds.length
        ? item.suggestedAssigneeIds
        : item.ownerId
          ? [item.ownerId]
          : [],
    );
    setNewDate(start);
    setNewEndDate(end.toISOString().slice(0, 10));
    setNewFirstTask("");
    setNewFirstTaskUrl("");
    setNewFirstSubtask("");
    setNewFirstSubtaskUrl("");
    setNewVisibility(item.visibility === "private" ? "private" : "public");
    setNewPrivateSetup(createEmptyPrivateSetup());
    setShowCreateModal(true);
  }

  function updateActivity(
    activityId: string,
    patch: Partial<Activity>,
    successMessage?: string,
  ) {
    schedulePersist(
      {
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.map((activity) =>
          activity.id === activityId
            ? { ...activity, ...patch, updatedAt: new Date().toISOString() }
            : activity,
        ),
      },
      successMessage,
    );
  }

  function requestFinishedDateChange(activityId: string, newDate: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;

    const previousDate = activity.finishedDate || "";
    if (!newDate || newDate === previousDate) return;

    if (previousDate && newDate > previousDate) {
      setDateExtensionModal({ activityId, previousDate, newDate });
      setDateExtensionReason("");
      return;
    }

    updateActivity(activityId, { finishedDate: newDate });
  }

  function cancelDateExtension() {
    setDateExtensionModal(null);
    setDateExtensionReason("");
  }

  function confirmDateExtension() {
    if (!dateExtensionModal) return;

    const reason = dateExtensionReason.trim();
    if (!reason) {
      toast.error(t.tasks.toast.dateExtensionRequired);
      return;
    }

    const activity = getPendingActivity(dateExtensionModal.activityId);
    if (!activity) return;

    const extension: ActivityDateExtension = {
      id: createId("ext"),
      previousDate: dateExtensionModal.previousDate,
      newDate: dateExtensionModal.newDate,
      reason,
      createdAt: new Date().toISOString(),
    };

    updateActivity(
      dateExtensionModal.activityId,
      {
        finishedDate: dateExtensionModal.newDate,
        dateExtensions: [...(activity.dateExtensions || []), extension],
      },
      t.tasks.toast.dateExtensionSaved,
    );
    cancelDateExtension();
  }

  function removeActivity(activityId: string) {
    if (!window.confirm(t.tasks.confirmDeleteActivity)) return;
    deletedIdsRef.current.activities.push(activityId);
    void schedulePersist(
      {
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.filter((item) => item.id !== activityId),
      },
      t.common.saved,
    );
  }

  function addNote(activityId: string) {
    const text = (noteDrafts[activityId] || "").trim();
    if (!text) {
      toast.error(t.tasks.toast.noteRequired);
      return;
    }
    const note: TaskNote = {
      id: createId("note"),
      text,
      createdAt: new Date().toISOString(),
    };
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    updateActivity(activityId, { notes: [note, ...(activity.notes || [])] }, t.tasks.toast.noteAdded);
    setNoteDrafts((prev) => ({ ...prev, [activityId]: "" }));
    setNotesOpenId(activityId);
  }

  function removeNote(activityId: string, noteId: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    updateActivity(
      activityId,
      { notes: (activity.notes || []).filter((note) => note.id !== noteId) },
      t.tasks.toast.noteDeleted,
    );
  }

  function addTask(activityId: string) {
    const draft = newTaskDraft[activityId] || { title: "", objective: "", url: "" };
    const title = draft.title.trim();
    if (!title) {
      toast.error(t.tasks.toast.taskTitleRequired);
      return;
    }
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    updateActivity(
      activityId,
      {
        tasks: [
          ...activity.tasks,
          {
            id: createId("task"),
            activityId,
            title,
            objective: draft.objective.trim(),
            status: "waiting",
            done: false,
            url: draft.url.trim(),
            subtasks: [],
          },
        ],
      },
      t.tasks.toast.taskAdded,
    );
    setNewTaskDraft((prev) => ({
      ...prev,
      [activityId]: { title: "", objective: "", url: "" },
    }));
    setExpandedActivityId(activityId);
  }

  function removeTask(activityId: string, taskId: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const nextTasks = activity.tasks.filter((item) => item.id !== taskId);
    const derived = deriveActivityStatusFromTasks(nextTasks);
    updateActivity(
      activityId,
      {
        tasks: nextTasks,
        ...(derived && derived !== activity.status ? { status: derived } : {}),
      },
      t.tasks.toast.taskDeleted,
    );
    if (expandedTaskId === taskId) setExpandedTaskId(null);
  }

  function updateTaskFields(
    activityId: string,
    taskId: string,
    patch: Partial<Task>,
    successMessage?: string,
  ) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const nextTasks = activity.tasks.map((task) => {
      if (task.id !== taskId) return task;
      const next = { ...task, ...patch };
      if (patch.status) {
        next.status = patch.status;
        next.done = patch.status === "done";
      }
      return next;
    });
    updateActivity(activityId, { tasks: nextTasks }, successMessage);
  }

  function beginPendingReview(
    activity: Activity,
    nextTasks: Task[],
    nextStatus: TaskStatus = "pending_review",
  ) {
    setReviewRevert({
      activityId: activity.id,
      status: activity.status,
      tasks: activity.tasks.map((task) => ({
        ...task,
        subtasks: task.subtasks.map((sub) => ({ ...sub })),
      })),
    });
    commitBoard({
      ...pendingBoardRef.current,
      activities: pendingBoardRef.current.activities.map((item) =>
        item.id === activity.id
          ? {
              ...item,
              status: nextStatus,
              tasks: nextTasks,
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
    });
    toast.info("Confirma el aviso de revisión o cierra para cancelar");
    window.setTimeout(() => setReviewModalActivityId(activity.id), 0);
  }

  function maybeOpenDoneModal(activityId: string, previousStatus: TaskStatus, nextStatus: TaskStatus | null) {
    if (nextStatus === "done" && previousStatus !== "done") {
      window.setTimeout(() => {
        setExpandedActivityId(null);
        setCompleteActivityId(activityId);
      }, 0);
    }
  }

  function setTaskStatus(activityId: string, taskId: string, status: TaskStatus) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const task = activity.tasks.find((item) => item.id === taskId);
    if (!task) return;

    const label = taskStatuses.find((item) => item.value === status)?.label || status;
    const nextTasks = activity.tasks.map((item) => {
      if (item.id !== taskId) return item;
      const nextSubtasks =
        status === "done" && item.subtasks.length
          ? item.subtasks.map((sub) => ({
              ...sub,
              status: "done" as TaskStatus,
              done: true,
            }))
          : item.subtasks;
      return {
        ...item,
        status,
        done: status === "done",
        subtasks: nextSubtasks,
      };
    });
    const derivedActivity = deriveActivityStatusFromTasks(nextTasks);

    if (
      derivedActivity === "pending_review" &&
      activity.status !== "pending_review"
    ) {
      beginPendingReview(activity, nextTasks, "pending_review");
      return;
    }

    const activityLabel = derivedActivity
      ? taskStatuses.find((item) => item.value === derivedActivity)?.label
      : null;
    const message =
      activityLabel && derivedActivity && derivedActivity !== activity.status
        ? `Tarea: ${label} · Actividad: ${activityLabel}`
        : `Tarea: ${label}`;

    updateActivity(
      activityId,
      {
        tasks: nextTasks,
        ...(derivedActivity ? { status: derivedActivity } : {}),
      },
      message,
    );
    maybeOpenDoneModal(activityId, activity.status, derivedActivity);
  }

  function updateSubtask(
    activityId: string,
    taskId: string,
    subtaskId: string,
    patch: Partial<Subtask>,
    successMessage?: string,
  ) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const task = activity.tasks.find((item) => item.id === taskId);
    if (!task) return;

    const statusLabel = patch.status
      ? taskStatuses.find((item) => item.value === patch.status)?.label
      : null;

    const nextSubtasks = task.subtasks.map((item) => {
      if (item.id !== subtaskId) return item;
      const next = { ...item, ...patch };
      if (patch.status) {
        next.status = patch.status;
        next.done = patch.status === "done";
      }
      return next;
    });

    const derivedTaskStatus = patch.status
      ? deriveTaskStatusFromSubtasks(nextSubtasks)
      : null;

    const nextTasks = activity.tasks.map((item) => {
      if (item.id !== taskId) return item;
      return {
        ...item,
        subtasks: nextSubtasks,
        ...(derivedTaskStatus
          ? { status: derivedTaskStatus, done: derivedTaskStatus === "done" }
          : {}),
      };
    });

    const derivedActivityStatus = deriveActivityStatusFromTasks(nextTasks);

    if (
      derivedActivityStatus === "pending_review" &&
      activity.status !== "pending_review"
    ) {
      beginPendingReview(activity, nextTasks, "pending_review");
      return;
    }

    const taskStatusLabel = derivedTaskStatus
      ? taskStatuses.find((item) => item.value === derivedTaskStatus)?.label
      : null;
    const activityStatusLabel = derivedActivityStatus
      ? taskStatuses.find((item) => item.value === derivedActivityStatus)?.label
      : null;

    let message: string | undefined = successMessage;
    if (!message && statusLabel) {
      const parts = [`Subtarea: ${statusLabel}`];
      if (taskStatusLabel && derivedTaskStatus && derivedTaskStatus !== task.status) {
        parts.push(`Tarea: ${taskStatusLabel}`);
      }
      if (
        activityStatusLabel &&
        derivedActivityStatus &&
        derivedActivityStatus !== activity.status
      ) {
        parts.push(`Actividad: ${activityStatusLabel}`);
      }
      message = parts.join(" · ");
    }

    updateActivity(
      activityId,
      {
        tasks: nextTasks,
        ...(derivedActivityStatus ? { status: derivedActivityStatus } : {}),
      },
      message,
    );
    maybeOpenDoneModal(activityId, activity.status, derivedActivityStatus);
  }

  function addSubtask(activityId: string, taskId: string) {
    const draft = newSubtaskDraft[taskId] || { title: "", objective: "", url: "" };
    const title = draft.title.trim();
    if (!title) {
      toast.error(t.tasks.toast.subtaskTitleRequired);
      return;
    }
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const task = activity.tasks.find((item) => item.id === taskId);
    if (!task) return;

    updateTaskFields(
      activityId,
      taskId,
      {
        subtasks: [
          ...task.subtasks,
          {
            id: createId("sub"),
            title,
            objective: draft.objective.trim(),
            status: "waiting",
            done: false,
            url: draft.url.trim(),
          },
        ],
      },
      t.tasks.toast.subtaskAdded,
    );
    setNewSubtaskDraft((prev) => ({
      ...prev,
      [taskId]: { title: "", objective: "", url: "" },
    }));
    setExpandedTaskId(taskId);
  }

  function removeSubtask(activityId: string, taskId: string, subtaskId: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const task = activity.tasks.find((item) => item.id === taskId);
    if (!task) return;

    const nextSubtasks = task.subtasks.filter((item) => item.id !== subtaskId);
    const derivedTask = deriveTaskStatusFromSubtasks(nextSubtasks);
    const nextTasks = activity.tasks.map((item) =>
      item.id === taskId
        ? {
            ...item,
            subtasks: nextSubtasks,
            ...(derivedTask ? { status: derivedTask, done: derivedTask === "done" } : {}),
          }
        : item,
    );
    const derivedActivity = deriveActivityStatusFromTasks(nextTasks);
    updateActivity(
      activityId,
      {
        tasks: nextTasks,
        ...(derivedActivity && derivedActivity !== activity.status
          ? { status: derivedActivity }
          : {}),
      },
      t.tasks.toast.subtaskDeleted,
    );
  }

  function reorderTasks(activityId: string, fromTaskId: string, toTaskId: string) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const tasks = moveItemById(activity.tasks, fromTaskId, toTaskId);
    if (tasks.every((task, index) => task.id === activity.tasks[index]?.id)) return;
    updateActivity(activityId, { tasks });
  }

  function reorderSubtasks(
    activityId: string,
    taskId: string,
    fromSubtaskId: string,
    toSubtaskId: string,
  ) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const task = activity.tasks.find((item) => item.id === taskId);
    if (!task) return;
    const subtasks = moveItemById(task.subtasks, fromSubtaskId, toSubtaskId);
    if (subtasks.every((subtask, index) => subtask.id === task.subtasks[index]?.id)) return;
    const nextTasks = activity.tasks.map((item) =>
      item.id === taskId ? { ...item, subtasks } : item,
    );
    updateActivity(activityId, { tasks: nextTasks });
  }

  function setActivityStatus(activityId: string, status: TaskStatus) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;
    const label = taskStatuses.find((item) => item.value === status)?.label || status;

    if (status === "pending_review" && activity.status !== "pending_review") {
      beginPendingReview(activity, activity.tasks, "pending_review");
      return;
    }

    setReviewRevert(null);
    updateActivity(activityId, { status }, `Estado: ${label}`);
    if (status === "done") {
      window.setTimeout(() => {
        setExpandedActivityId(null);
        setCompleteActivityId(activityId);
      }, 0);
    }
  }

  async function handleAssistantCreate(
    activity: Activity,
    privateSetup?: PrivateSetupValues,
  ) {
    const ok = await persist(
      {
        ...pendingBoardRef.current,
        activities: [activity, ...pendingBoardRef.current.activities],
      },
      t.tasks.toast.activityCreated,
    );
    if (ok) {
      if (activity.visibility === "private" && privateSetup) {
        try {
          await setupPrivateItem("activity", activity.id, privateSetup);
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : t.tasks.toast.privateKeyError,
          );
        }
      }
      setTab("tasks");
      setViewMode("list");
      if (activity.assigneeIds.length === 1) {
        setSelectedMemberId(activity.assigneeIds[0]);
      }
      if (activity.tasks.length) setExpandedActivityId(activity.id);
    }
    return ok;
  }

  async function handleAssistantConvertFromBank(
    bankItemId: string,
    activity: Activity,
    privateSetup?: PrivateSetupValues,
  ) {
    const sourceBankItem = (board.bank || []).find((item) => item.id === bankItemId);
    const now = new Date().toISOString();
    const nextBank = (pendingBoardRef.current.bank || []).map((item) =>
      item.id === bankItemId
        ? {
            ...item,
            convertedActivityId: activity.id,
            updatedAt: now,
          }
        : item,
    );
    const ok = await persist(
      {
        ...pendingBoardRef.current,
        activities: [activity, ...pendingBoardRef.current.activities],
        bank: nextBank,
      },
      t.tasks.toast.activityFromBank,
    );
    if (ok) {
      if (activity.visibility === "private") {
        try {
          if (sourceBankItem?.visibility === "private") {
            await copyPrivateItemAuth("bank", bankItemId, "activity", activity.id);
          } else if (privateSetup) {
            await setupPrivateItem("activity", activity.id, privateSetup);
          }
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : t.tasks.toast.privateKeyError,
          );
        }
      }
      setTab("tasks");
      setViewMode("list");
      if (activity.assigneeIds.length === 1) {
        setSelectedMemberId(activity.assigneeIds[0]);
      }
      if (activity.tasks.length) setExpandedActivityId(activity.id);
    }
    return ok;
  }

  async function handleAssistantUpdate(input: {
    activityId: string;
    status: TaskStatus;
    note: string;
    tasks: Task[];
  }) {
    const activity = getPendingActivity(input.activityId);
    if (!activity) return false;

    const normalizedTasks = input.tasks.map((task) =>
      normalizeTask({ ...task, activityId: input.activityId }, input.activityId),
    );

    const notes =
      input.note.trim().length > 0
        ? [
            {
              id: createId("note"),
              text: input.note.trim(),
              createdAt: new Date().toISOString(),
            } satisfies TaskNote,
            ...(activity.notes || []),
          ]
        : activity.notes || [];

    if (input.status === "pending_review" && activity.status !== "pending_review") {
      if (input.note.trim()) {
        const okNotes = await persist({
          ...pendingBoardRef.current,
          activities: pendingBoardRef.current.activities.map((item) =>
            item.id === activity.id
              ? {
                  ...item,
                  tasks: normalizedTasks,
                  notes,
                  updatedAt: new Date().toISOString(),
                }
              : item,
          ),
        });
        if (!okNotes) return false;
      }
      beginPendingReview(
        { ...activity, notes, tasks: normalizedTasks },
        normalizedTasks,
        "pending_review",
      );
      return true;
    }

    const label =
      taskStatuses.find((item) => item.value === input.status)?.label || input.status;
    const ok = await persist(
      {
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.map((item) =>
          item.id === activity.id
            ? {
                ...item,
                status: input.status,
                tasks: normalizedTasks,
                notes,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      },
      input.note.trim()
        ? `Avance guardado · ${label} · nota agregada`
        : `Avance guardado · ${label}`,
    );
    if (ok) {
      setExpandedActivityId(activity.id);
    }
    if (ok && input.status === "done") {
      window.setTimeout(() => {
        setExpandedActivityId(null);
        setCompleteActivityId(activity.id);
      }, 0);
    }
    return ok;
  }

  function closeReviewModal() {
    if (reviewRevert && reviewRevert.activityId === reviewModalActivityId) {
      const previousLabel =
        taskStatuses.find((item) => item.value === reviewRevert.status)?.label ||
        reviewRevert.status;
      commitBoard({
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.map((activity) =>
          activity.id === reviewRevert.activityId
            ? {
                ...activity,
                status: reviewRevert.status,
                tasks: reviewRevert.tasks,
                updatedAt: new Date().toISOString(),
              }
            : activity,
        ),
      });
      toast.info(`Revisión cancelada · vuelve a ${previousLabel}`);
    }
    setReviewRevert(null);
    setReviewModalActivityId(null);
  }

  function saveReviewMessage(activityId: string, message: ReviewMessage) {
    const snapshot = pendingBoardRef.current.activities.find(
      (activity) => activity.id === activityId,
    );
    setReviewRevert(null);
    setReviewModalActivityId(null);
    schedulePersist(
      {
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.map((activity) =>
          activity.id === activityId
            ? {
                ...activity,
                status: "pending_review",
                tasks: snapshot?.tasks || activity.tasks,
                reviewMessages: [message, ...(activity.reviewMessages || [])],
                updatedAt: new Date().toISOString(),
              }
            : activity,
        ),
      },
      t.tasks.toast.reviewSaved,
    );
    setReviewHistoryOpenId(activityId);
  }

  function recordReviewResponse(activityId: string, value: ReviewResponseValue) {
    const activity = getPendingActivity(activityId);
    if (!activity) return;

    const respondedBy = sessionName.trim() || "Equipo";
    const now = new Date().toISOString();
    const label = reviewResponseLabel(value);
    let messages = [...(activity.reviewMessages || [])];

    if (!messages.length) {
      const assigneeNames = (activity.assigneeIds || [])
        .map((id) => board.members.find((member) => member.id === id)?.name)
        .filter(Boolean) as string[];
      messages = [
        {
          id: createId("review"),
          recipientIds: [...(activity.assigneeIds || [])],
          recipientNames: assigneeNames,
          body: "",
          url: activity.processUrl || activity.deliverableUrl || "",
          fullText: "Respuesta registrada en el panel (sin mensaje WhatsApp previo).",
          createdAt: now,
          channel: "copied",
          response: value,
          responseAt: now,
          responseBy: respondedBy,
        },
      ];
    } else {
      messages = messages.map((message, index) =>
        index === 0
          ? {
              ...message,
              response: value,
              responseAt: now,
              responseBy: respondedBy,
            }
          : message,
      );
    }

    updateActivity(
      activityId,
      { reviewMessages: messages },
      `Respuesta de revisión: ${label}`,
    );
    setReviewHistoryOpenId(activityId);
  }

  function openDeliveryModal(activity: Activity) {
    if (activity.status !== "done") return;
    setExpandedActivityId(null);
    setCompleteActivityId(activity.id);
  }

  function saveDeliveryUrls(urls: { processUrl: string; deliverableUrl: string }) {
    if (!completeActivityId) return;
    const activityId = completeActivityId;
    void schedulePersist(
      {
        ...pendingBoardRef.current,
        activities: pendingBoardRef.current.activities.map((activity) =>
          activity.id === activityId
            ? {
                ...activity,
                processUrl: urls.processUrl,
                deliverableUrl: urls.deliverableUrl,
                status: "done",
                updatedAt: new Date().toISOString(),
              }
            : activity,
        ),
      },
      "Entrega guardada",
    ).then((ok) => {
      if (ok) setCompleteActivityId(null);
    });
  }

  function shareCompletedActivityOnWhatsApp(activity: Activity) {
    const people = (activity.assigneeIds || [])
      .map((id) => board.members.find((m) => m.id === id)?.name)
      .filter(Boolean) as string[];
    const who =
      people.length === 0
        ? "el equipo"
        : people.length === 1
          ? people[0]
          : people.slice(0, -1).join(", ") + " y " + people[people.length - 1];

    const lines = [
      "¡Hola equipo! 🎉",
      "",
      `${who} terminó la actividad:`,
      `“${activity.title}”`,
      "",
    ];

    if (activity.objective?.trim()) {
      lines.push(`🎯 Objetivo:`, activity.objective.trim(), "");
    }

    if (activity.processUrl) {
      lines.push(`🔗 URL del proceso:`, activity.processUrl, "");
    }
    if (activity.deliverableUrl) {
      lines.push(`📦 URL del entregable:`, activity.deliverableUrl, "");
    }
    if (!activity.processUrl && !activity.deliverableUrl) {
      lines.push("(Aún no hay links de proceso ni entregable.)", "");
    }

    lines.push("¡Gran trabajo! ✨", "", "— Inspiralab");

    const text = lines.join("\n");
    const href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(href, "_blank", "noopener,noreferrer");
    toast.success(t.tasks.toast.whatsappReady);
  }

  function openActivityFromReport(activityId: string) {
    const activity = pendingBoardRef.current.activities.find((item) => item.id === activityId);
    setTab("tasks");
    setViewMode("list");
    setSelectedMemberId(
      activity && activity.assigneeIds.length === 1 ? activity.assigneeIds[0] : "all",
    );
    setExpandedActivityId(activityId);
    focusTargetRef.current = `activity-${activityId}`;
  }

  function openBankItemFromReport(bankId: string) {
    const item = (pendingBoardRef.current.bank || []).find((entry) => entry.id === bankId);
    setTab("tasks");
    setViewMode("bank");
    setEditingBankId(null);
    setViewingBankId(bankId);
    if (item?.ownerId) setSelectedMemberId(item.ownerId);
    focusTargetRef.current = `bank-item-${bankId}`;
  }

  function renderActivityCards(activities: Activity[]) {
    return activities.map((activity) => {
                        if (
                          activity.visibility === "private" &&
                          !isPrivateContentVisible(
                            "activity",
                            activity.id,
                            Boolean(activity.title.trim() || activity.objective?.trim()),
                          )
                        ) {
                          return (
                            <div id={`activity-${activity.id}`} key={activity.id}>
                              <PrivateLockedCard
                                kind="actividad"
                                onUnlock={() =>
                                  setUnlockTarget({
                                    itemType: "activity",
                                    itemId: activity.id,
                                  })
                                }
                              />
                            </div>
                          );
                        }

                        const progress = getActivityProgress(activity);
                        const reviewState = latestReviewResponse(activity.reviewMessages);
                        const expanded = expandedActivityId === activity.id;
                        const canComplete = activity.status === "done";
                        const statusColor =
                          statusColors[activity.status] || statusColors.waiting;
                        const assignees = (activity.assigneeIds || [])
                          .map((id) => board.members.find((m) => m.id === id))
                          .filter(Boolean) as TeamMember[];

                        return (
                          <article
                            id={`activity-${activity.id}`}
                            key={activity.id}
                            className="min-w-0 max-w-full overflow-hidden border border-[color:var(--line)] bg-white"
                          >
                            <div className="min-w-0 p-3 sm:p-4 md:p-5">
                              <div className="flex min-w-0 flex-col gap-3">
                                <div className="flex min-w-0 items-start gap-2">
                                  <TaskSemaphore color={statusColor.bg} />
                                  <AutoGrowTextarea
                                    ariaLabel={t.common.title}
                                    defaultValue={str(activity.title)}
                                    key={`activity-title-${activity.id}-${activity.updatedAt}`}
                                    onBlur={(e) => {
                                      const title = e.target.value.trim();
                                      if (!title) {
                                        e.target.value = activity.title;
                                        toast.error(t.tasks.toast.titleRequired);
                                        return;
                                      }
                                      if (title !== activity.title) {
                                        updateActivity(
                                          activity.id,
                                          { title },
                                          t.common.saved,
                                        );
                                      }
                                    }}
                                    className="min-w-0 flex-1 border border-transparent bg-transparent px-1 font-[family-name:var(--font-display)] text-lg font-bold outline-none hover:border-[color:var(--line)] focus:border-[color:var(--accent)]"
                                  />
                                </div>
                                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 [&>button]:w-full [&>button]:max-w-full [&>button]:basis-full [&>button]:whitespace-normal [&>button]:text-left sm:[&>button]:w-auto sm:[&>button]:basis-auto">
                                  <span
                                    className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                                    style={{
                                      backgroundColor: statusColor.bg,
                                      color: statusColor.text,
                                    }}
                                  >
                                    {statusColor.label}
                                  </span>
                                  <span
                                    className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${bankPriorityClass(normalizeBankPriority(activity.priority), true)}`}
                                  >
                                    {bankPriorityLabel(normalizeBankPriority(activity.priority))}
                                  </span>
                                  {activity.visibility === "private" ? (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-[#1e293b] text-white">
                                      {t.common.private}
                                    </span>
                                  ) : null}
                                  {assignees.length > 0 ? (
                                    <div
                                      className="flex items-center gap-2"
                                      title={assignees.map((m) => m.name).join(", ")}
                                    >
                                      {assignees.slice(0, 4).map((member) => (
                                        <RemovableAssigneeAvatar
                                          key={member.id}
                                          member={member}
                                          canRemove={assignees.length > 1}
                                          removeTitle={`${t.common.remove} ${member.name}`}
                                          onRemove={() =>
                                            toggleActivityAssignee(activity.id, member.id)
                                          }
                                        />
                                      ))}
                                      {assignees.length > 4 ? (
                                        <span className="text-[10px] font-semibold text-[color:var(--muted)]">
                                          +{assignees.length - 4}
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : null}
                                  {activity.visibility === "private" &&
                                  isPrivateContentVisible(
                                    "activity",
                                    activity.id,
                                    Boolean(activity.title.trim() || activity.objective?.trim()),
                                  ) ? (
                                    <PrivateLockButton
                                      locked={false}
                                      onClick={() => relockPrivateItem("activity", activity.id)}
                                      label={t.private.lockAgain}
                                    />
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={!canComplete}
                                    title={
                                      canComplete
                                        ? "Agregar URLs de entrega"
                                        : "Cambia el estado a Terminada para activar"
                                    }
                                    onClick={() => openDeliveryModal(activity)}
                                    className={`px-3 py-1.5 text-xs font-semibold ${
                                      canComplete
                                        ? "bg-[color:var(--accent)] text-white"
                                        : "cursor-not-allowed border border-[color:var(--line)] text-[color:var(--muted)] opacity-50"
                                    }`}
                                  >
                                    {t.tasks.deliveryUrls}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNotesOpenId(
                                        notesOpenId === activity.id ? null : activity.id,
                                      )
                                    }
                                    className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                  >
                                    {t.tasks.notes} ({(activity.notes || []).length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (activity.status !== "pending_review") {
                                        setActivityStatus(activity.id, "pending_review");
                                      } else {
                                        setReviewModalActivityId(activity.id);
                                      }
                                    }}
                                    className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                  >
                                    {t.tasks.notifyReview}
                                  </button>
                                  {(activity.reviewMessages || []).length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReviewHistoryOpenId(
                                          reviewHistoryOpenId === activity.id
                                            ? null
                                            : activity.id,
                                        )
                                      }
                                      className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                    >
                                      {t.tasks.reviewMessages} ({(activity.reviewMessages || []).length})
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedActivityId(expanded ? null : activity.id)
                                    }
                                    className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                  >
                                    {activity.tasks.length
                                      ? `${t.tasks.tasksSection} (${activity.tasks.length})`
                                      : `${t.common.add} ${t.tasks.tasksSection.toLowerCase()}`}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeActivity(activity.id)}
                                    className="text-xs font-semibold text-[color:var(--accent)]"
                                  >
                                    {t.common.delete}
                                  </button>
                                </div>
                                <div className="space-y-3">
                                  <div className="flex flex-wrap gap-2">
                                    {(
                                      [
                                        ["urgent", t.tasks.bankPriorityUrgent],
                                        ["medium", t.tasks.bankPriorityMedium],
                                        ["low", t.tasks.bankPriorityLow],
                                      ] as const
                                    ).map(([value, label]) => (
                                      <button
                                        key={value}
                                        type="button"
                                        onClick={() => {
                                          if (normalizeBankPriority(activity.priority) === value) return;
                                          updateActivity(
                                            activity.id,
                                            { priority: value },
                                            t.common.saved,
                                          );
                                        }}
                                        className={`border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${bankPriorityClass(value, normalizeBankPriority(activity.priority) === value)}`}
                                      >
                                        {label}
                                      </button>
                                    ))}
                                  </div>

                                  <textarea
                                    aria-label={t.tasks.activityObjective}
                                    defaultValue={str(activity.objective)}
                                    key={`activity-objective-${activity.id}-${activity.updatedAt}`}
                                    rows={2}
                                    onBlur={(e) => {
                                      const objective = e.target.value.trim();
                                      if (objective !== (activity.objective || "")) {
                                        updateActivity(
                                          activity.id,
                                          { objective },
                                          t.common.saved,
                                        );
                                      }
                                    }}
                                    placeholder={t.tasks.activityObjectivePlaceholder}
                                    className="w-full resize-y border border-transparent bg-transparent px-1 text-sm text-[color:var(--muted)] outline-none hover:border-[color:var(--line)] focus:border-[color:var(--accent)]"
                                  />

                                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    <label className="min-w-0 space-y-1 text-sm text-[color:var(--muted)]">
                                      <span className="block text-[10px] font-semibold uppercase">
                                        {t.tasks.statusActivity}
                                      </span>
                                      <select
                                        value={str(activity.status) || "waiting"}
                                        onChange={(e) =>
                                          setActivityStatus(
                                            activity.id,
                                            e.target.value as TaskStatus,
                                          )
                                        }
                                        className={`w-full min-w-0 max-w-full border border-[color:var(--line)] px-2 py-1.5 text-sm font-semibold ${
                                          STATUS_STYLES[activity.status] || STATUS_STYLES.waiting
                                        }`}
                                      >
                                        {taskStatuses.map((item) => (
                                          <option key={item.value} value={item.value}>
                                            {item.label}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="min-w-0 space-y-1 text-sm text-[color:var(--muted)]">
                                      <span className="block text-[10px] font-semibold uppercase">
                                        {t.common.start}
                                      </span>
                                      <input
                                        type="date"
                                        value={str(activity.date)}
                                        onChange={(e) =>
                                          updateActivity(activity.id, { date: e.target.value })
                                        }
                                        className="w-full min-w-0 max-w-full border border-[color:var(--line)] bg-white px-2 py-1.5 text-sm text-[color:var(--ink)]"
                                      />
                                    </label>
                                    <label className="min-w-0 space-y-1 text-sm text-[color:var(--muted)]">
                                      <span className="block text-[10px] font-semibold uppercase">
                                        {t.common.end}
                                      </span>
                                      <input
                                        type="date"
                                        value={str(activity.finishedDate)}
                                        onChange={(e) =>
                                          requestFinishedDateChange(
                                            activity.id,
                                            e.target.value,
                                          )
                                        }
                                        className="w-full min-w-0 max-w-full border border-[color:var(--line)] bg-white px-2 py-1.5 text-sm text-[color:var(--ink)]"
                                      />
                                    </label>
                                    {(activity.dateExtensions || []).length > 0 ? (
                                      <div className="min-w-0 space-y-2 text-sm text-[color:var(--muted)] sm:col-span-2 lg:col-span-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="block text-[10px] font-semibold uppercase">
                                            {t.tasks.dateExtensionsHistory}
                                          </span>
                                          <span className="rounded-full bg-[#fff1f4] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--accent)]">
                                            {formatAdmin(t.tasks.dateExtensionsCount, {
                                              count: (activity.dateExtensions || []).length,
                                            })}
                                          </span>
                                        </div>
                                        <ul className="space-y-2 border border-[color:var(--line)] bg-[color:var(--mist)]/30 p-3 text-xs">
                                          {(activity.dateExtensions || []).map((entry) => (
                                            <li key={entry.id} className="space-y-1">
                                              <p className="font-semibold text-[color:var(--ink)]">
                                                {formatAdmin(t.tasks.dateExtensionFromTo, {
                                                  from: formatShortDate(entry.previousDate),
                                                  to: formatShortDate(entry.newDate),
                                                })}
                                              </p>
                                              <p>{entry.reason}</p>
                                              <p className="text-[10px] text-[color:var(--muted)]">
                                                {new Date(entry.createdAt).toLocaleString()}
                                              </p>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    ) : null}
                                    <div className="min-w-0 space-y-1 text-sm text-[color:var(--muted)] sm:col-span-2 lg:col-span-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="block text-[10px] font-semibold uppercase">
                                          {t.tasks.whoDoesIt}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingAssigneesActivityId((prev) =>
                                              prev === activity.id ? null : activity.id,
                                            )
                                          }
                                          className="text-[11px] font-semibold text-[color:var(--accent)]"
                                        >
                                          {editingAssigneesActivityId === activity.id
                                            ? t.common.confirm
                                            : t.common.add}
                                        </button>
                                      </div>
                                      {assignees.length === 0 ? (
                                        <p className="text-xs text-[color:var(--muted)]">
                                          Sin personas asignadas
                                        </p>
                                      ) : (
                                        <div className="flex flex-wrap gap-2">
                                          {assignees.map((member) => (
                                            <div
                                              key={member.id}
                                              className="flex items-center gap-2 border border-[color:var(--line)] bg-white px-2 py-1.5"
                                            >
                                              <RemovableAssigneeAvatar
                                                member={member}
                                                canRemove={assignees.length > 1}
                                                removeTitle={`${t.common.remove} ${member.name}`}
                                                onRemove={() =>
                                                  toggleActivityAssignee(
                                                    activity.id,
                                                    member.id,
                                                  )
                                                }
                                              />
                                              <span className="text-xs font-semibold text-[color:var(--ink)]">
                                                {member.name}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {editingAssigneesActivityId === activity.id ? (
                                        <div className="mt-2 space-y-2 border border-dashed border-[color:var(--line)] p-3">
                                          <p className="text-[11px] text-[color:var(--muted)]">
                                            Toca para agregar a alguien del equipo:
                                          </p>
                                          <div className="flex flex-wrap gap-2">
                                            {board.members
                                              .filter(
                                                (member) =>
                                                  !(activity.assigneeIds || []).includes(
                                                    member.id,
                                                  ),
                                              )
                                              .map((member) => (
                                                <button
                                                  key={member.id}
                                                  type="button"
                                                  onClick={() =>
                                                    toggleActivityAssignee(
                                                      activity.id,
                                                      member.id,
                                                    )
                                                  }
                                                  className="flex items-center gap-2 border border-[color:var(--line)] bg-white px-2.5 py-1.5 text-left hover:border-[color:var(--accent)]"
                                                >
                                                  <MemberAvatar
                                                    name={member.name}
                                                    photo={member.photo}
                                                  />
                                                  <span className="text-xs font-semibold text-[color:var(--ink)]">
                                                    {member.name}
                                                  </span>
                                                  <span className="text-[11px] font-semibold text-[color:var(--accent)]">
                                                    +
                                                  </span>
                                                </button>
                                              ))}
                                            {board.members.every((member) =>
                                              (activity.assigneeIds || []).includes(member.id),
                                            ) ? (
                                              <p className="text-xs text-[color:var(--muted)]">
                                                Todo el equipo ya está en esta actividad.
                                              </p>
                                            ) : null}
                                          </div>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div>
                                    <div className="mb-1 flex justify-between text-xs font-semibold">
                                      <span className="text-[color:var(--muted)]">{t.common.progress}</span>
                                      <span>{progress}%</span>
                                    </div>
                                    <div className="h-2 bg-[color:var(--mist)]">
                                      <div
                                        className="h-full bg-[color:var(--accent)] transition-all"
                                        style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                                      />
                                    </div>
                                    <p className="mt-1 text-[11px] text-[color:var(--muted)]">
                                      {!activity.tasks.length
                                        ? "Sin tareas: el avance sigue el estado de la actividad."
                                        : "Cada tarea y subtarea Terminada suma al porcentaje."}
                                    </p>
                                  </div>

                                  {activity.status === "pending_review" && (
                                    <ReviewResponsePanel
                                      currentResponse={reviewState?.value}
                                      respondedBy={reviewState?.by}
                                      respondedAt={reviewState?.at}
                                      disabled={saving}
                                      onRecord={(value) =>
                                        recordReviewResponse(activity.id, value)
                                      }
                                    />
                                  )}

                                  {activity.status === "done" && (
                                    <div className="space-y-2 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2.5">
                                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                                        Entrega terminada
                                      </p>
                                      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-4">
                                        {activity.processUrl ? (
                                          <a
                                            href={activity.processUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-sm font-semibold text-[color:var(--accent)] underline-offset-2 hover:underline"
                                          >
                                            URL del proceso
                                          </a>
                                        ) : (
                                          <span className="text-sm text-[color:var(--muted)]">
                                            Sin URL del proceso
                                          </span>
                                        )}
                                        {activity.deliverableUrl ? (
                                          <a
                                            href={activity.deliverableUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-sm font-semibold text-[color:var(--accent)] underline-offset-2 hover:underline"
                                          >
                                            URL del entregable
                                          </a>
                                        ) : (
                                          <span className="text-sm text-[color:var(--muted)]">
                                            Sin URL del entregable
                                          </span>
                                        )}
                                      </div>
                                      {(!activity.processUrl || !activity.deliverableUrl) && (
                                        <button
                                          type="button"
                                          onClick={() => openDeliveryModal(activity)}
                                          className="text-xs font-semibold text-[color:var(--accent)]"
                                        >
                                          Completar URLs de entrega
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          shareCompletedActivityOnWhatsApp(activity)
                                        }
                                        className="inline-flex items-center gap-1.5 bg-[#25D366] px-3 py-2 text-xs font-semibold text-white"
                                      >
                                        {t.tasks.shareWhatsapp}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {notesOpenId === activity.id && (
                              <div className="border-t border-[color:var(--line)] p-4">
                                <h4 className="text-sm font-bold">{t.tasks.notes}</h4>
                                <p className="mt-1 text-xs text-[color:var(--muted)]">
                                  Registra pendientes u observaciones. Cada nota guarda la fecha
                                  en que se escribió.
                                </p>

                                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                                  <textarea
                                    rows={2}
                                    placeholder={t.tasks.notePlaceholder}
                                    value={noteDrafts[activity.id] || ""}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({
                                        ...prev,
                                        [activity.id]: e.target.value,
                                      }))
                                    }
                                    className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => addNote(activity.id)}
                                    className="shrink-0 bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                                  >
                                    {t.tasks.addNote}
                                  </button>
                                </div>

                                {(activity.notes || []).length === 0 ? (
                                  <p className="mt-4 text-sm text-[color:var(--muted)]">
                                    Aún no hay notas en esta actividad.
                                  </p>
                                ) : (
                                  <ul className="mt-4 space-y-2">
                                    {(activity.notes || []).map((note) => (
                                      <li
                                        key={note.id}
                                        className="border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                      >
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0 flex-1">
                                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                                              {formatNoteDate(note.createdAt)}
                                            </p>
                                            <p className="mt-1 whitespace-pre-wrap text-sm text-[color:var(--ink)]">
                                              {note.text}
                                            </p>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => removeNote(activity.id, note.id)}
                                            className="shrink-0 text-xs font-semibold text-[color:var(--accent)]"
                                          >
                                            {t.common.remove}
                                          </button>
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}

                            {reviewHistoryOpenId === activity.id && (
                              <div className="border-t border-[color:var(--line)] p-4">
                                <h4 className="text-sm font-bold">{t.tasks.reviewMessages}</h4>
                                <p className="mt-1 text-xs text-[color:var(--muted)]">
                                  Mensajes enviados o copiados para pedir revisión al equipo.
                                </p>
                                <ul className="mt-3 space-y-3">
                                  {(activity.reviewMessages || []).map((message) => (
                                    <li
                                      key={message.id}
                                      className="border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                                          {formatNoteDate(message.createdAt)} ·{" "}
                                          {message.channel === "whatsapp"
                                            ? "WhatsApp"
                                            : "Texto copiado"}
                                        </p>
                                        <p className="text-xs text-[color:var(--muted)]">
                                          Para:{" "}
                                          {message.recipientNames.join(", ") ||
                                            "Sin destinatarios"}
                                        </p>
                                      </div>
                                      <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-[color:var(--ink)]">
                                        {message.fullText}
                                      </pre>
                                      {message.response ? (
                                        <p className="mt-2 text-xs font-semibold text-[color:var(--accent)]">
                                          Respuesta: {reviewResponseLabel(message.response)}
                                          {message.responseBy
                                            ? ` · ${message.responseBy}`
                                            : ""}
                                          {message.responseAt
                                            ? ` · ${formatNoteDate(message.responseAt)}`
                                            : ""}
                                        </p>
                                      ) : null}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {expanded && (
                              <div className="border-t border-[color:var(--line)] p-4">
                                <h4 className="text-sm font-bold">{t.tasks.tasksSection}</h4>
                                <p className="mt-1 text-xs text-[color:var(--muted)]">
                                  {t.tasks.tasksSectionHint}
                                </p>
                                <ul className="mt-3 space-y-3">
                                  {activity.tasks.map((task) => {
                                    const taskExpanded = expandedTaskId === task.id;
                                    const isDraggingTask = draggingTaskId === task.id;
                                    const isDragOverTask = dragOverTaskId === task.id;
                                    return (
                                      <li
                                        key={task.id}
                                        onDragOver={(event) => {
                                          if (!event.dataTransfer.types.includes(DRAG_TASK_TYPE)) return;
                                          event.preventDefault();
                                          setDragOverTaskId(task.id);
                                        }}
                                        onDragLeave={() => {
                                          if (dragOverTaskId === task.id) setDragOverTaskId(null);
                                        }}
                                        onDrop={(event) => {
                                          event.preventDefault();
                                          const fromId = event.dataTransfer.getData(DRAG_TASK_TYPE);
                                          if (fromId && fromId !== task.id) {
                                            reorderTasks(activity.id, fromId, task.id);
                                          }
                                          setDraggingTaskId(null);
                                          setDragOverTaskId(null);
                                        }}
                                        className={`border border-[color:var(--line)] bg-[color:var(--mist)] transition-shadow ${
                                          isDraggingTask ? "opacity-60" : ""
                                        } ${isDragOverTask ? "ring-2 ring-[color:var(--accent)]" : ""}`}
                                      >
                                        <div className="space-y-2 p-3">
                                          <div className="flex flex-col gap-2">
                                            <div className="flex items-center gap-1">
                                              <DragHandle
                                                label={`Reordenar tarea ${task.title || "sin título"}`}
                                                onDragStart={(event) => {
                                                  event.dataTransfer.setData(DRAG_TASK_TYPE, task.id);
                                                  event.dataTransfer.effectAllowed = "move";
                                                  setDraggingTaskId(task.id);
                                                }}
                                                onDragEnd={() => {
                                                  setDraggingTaskId(null);
                                                  setDragOverTaskId(null);
                                                }}
                                              />
                                            <AutoGrowTextarea
                                              ariaLabel="Título de la tarea"
                                              defaultValue={str(task.title)}
                                              key={`task-title-${task.id}-${task.status}-${task.url}-${task.objective}`}
                                              onBlur={(e) => {
                                                const title = e.target.value.trim();
                                                if (!title) {
                                                  e.target.value = task.title;
                                                  toast.error(
                                                    t.tasks.toast.taskTitleRequired,
                                                  );
                                                  return;
                                                }
                                                if (title !== task.title) {
                                                  updateTaskFields(
                                                    activity.id,
                                                    task.id,
                                                    { title },
                                                    t.tasks.toast.taskUpdated,
                                                  );
                                                }
                                              }}
                                              className={`min-w-0 flex-1 border border-transparent bg-transparent px-1 text-sm font-semibold outline-none hover:border-[color:var(--line)] focus:border-[color:var(--accent)] ${
                                                task.status === "done"
                                                  ? "text-[color:var(--muted)] line-through"
                                                  : ""
                                              }`}
                                            />
                                            </div>
                                            <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center [&>button]:w-full sm:[&>button]:w-auto">
                                              <select
                                                aria-label={t.tasks.statusTask}
                                                value={str(task.status) || "waiting"}
                                                onChange={(e) =>
                                                  setTaskStatus(
                                                    activity.id,
                                                    task.id,
                                                    e.target.value as TaskStatus,
                                                  )
                                                }
                                                className={`w-full min-w-0 border border-[color:var(--line)] px-2 py-1.5 text-xs font-semibold sm:w-auto sm:min-w-[10.5rem] ${
                                                  STATUS_STYLES[task.status] ||
                                                  STATUS_STYLES.waiting
                                                }`}
                                              >
                                                {taskStatuses.map((item) => (
                                                  <option key={item.value} value={item.value}>
                                                    {item.label}
                                                  </option>
                                                ))}
                                              </select>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setExpandedTaskId(
                                                    taskExpanded ? null : task.id,
                                                  )
                                                }
                                                className="border border-[color:var(--line)] bg-white px-2 py-1.5 text-xs font-semibold"
                                              >
                                                {task.subtasks.length
                                                  ? `${t.tasks.subtasks} (${task.subtasks.length})`
                                                  : t.tasks.subtasks}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  removeTask(activity.id, task.id)
                                                }
                                                className="text-xs font-semibold text-[color:var(--accent)]"
                                              >
                                                {t.common.remove}
                                              </button>
                                            </div>
                                          </div>
                                          <input
                                            type="url"
                                            placeholder={t.tasks.taskUrl}
                                            defaultValue={str(task.url)}
                                            key={`task-url-${task.id}-${task.url}`}
                                            onBlur={(e) => {
                                              const url = e.target.value.trim();
                                              if (url !== (task.url || "")) {
                                                updateTaskFields(activity.id, task.id, { url });
                                              }
                                            }}
                                            className="w-full border border-[color:var(--line)] bg-white px-2 py-1.5 text-xs"
                                          />
                                          <textarea
                                            aria-label={t.tasks.taskObjective}
                                            placeholder={t.tasks.taskObjectivePlaceholder}
                                            defaultValue={str(task.objective)}
                                            key={`task-objective-${task.id}-${task.objective}`}
                                            onBlur={(e) => {
                                              const objective = e.target.value.trim();
                                              if (objective !== (task.objective || "")) {
                                                updateTaskFields(activity.id, task.id, {
                                                  objective,
                                                });
                                              }
                                            }}
                                            rows={2}
                                            className="w-full resize-y border border-[color:var(--line)] bg-white px-2 py-1.5 text-xs"
                                          />
                                          {task.url ? (
                                            <a
                                              href={task.url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="inline-block text-xs font-semibold text-[color:var(--accent)]"
                                            >
                                              Abrir URL
                                            </a>
                                          ) : null}
                                        </div>

                                        {taskExpanded && (
                                          <div className="border-t border-[color:var(--line)] bg-white p-3">
                                            <h5 className="text-xs font-bold uppercase tracking-wide text-[color:var(--muted)]">
                                              {t.tasks.subtasks}
                                            </h5>
                                            <ul className="mt-2 space-y-2">
                                              {task.subtasks.map((subtask) => {
                                                const isDraggingSubtask =
                                                  draggingSubtaskId === subtask.id;
                                                const isDragOverSubtask =
                                                  dragOverSubtaskId === subtask.id;
                                                return (
                                                <li
                                                  key={subtask.id}
                                                  onDragOver={(event) => {
                                                    if (
                                                      !event.dataTransfer.types.includes(
                                                        DRAG_SUBTASK_TYPE,
                                                      )
                                                    ) {
                                                      return;
                                                    }
                                                    event.preventDefault();
                                                    setDragOverSubtaskId(subtask.id);
                                                  }}
                                                  onDragLeave={() => {
                                                    if (dragOverSubtaskId === subtask.id) {
                                                      setDragOverSubtaskId(null);
                                                    }
                                                  }}
                                                  onDrop={(event) => {
                                                    event.preventDefault();
                                                    const fromId = event.dataTransfer.getData(
                                                      DRAG_SUBTASK_TYPE,
                                                    );
                                                    if (fromId && fromId !== subtask.id) {
                                                      reorderSubtasks(
                                                        activity.id,
                                                        task.id,
                                                        fromId,
                                                        subtask.id,
                                                      );
                                                    }
                                                    setDraggingSubtaskId(null);
                                                    setDragOverSubtaskId(null);
                                                  }}
                                                  className={`space-y-2 border border-[color:var(--line)] px-3 py-2 transition-shadow ${
                                                    isDraggingSubtask ? "opacity-60" : ""
                                                  } ${
                                                    isDragOverSubtask
                                                      ? "ring-2 ring-[color:var(--accent)]"
                                                      : ""
                                                  }`}
                                                >
                                                  <div className="flex flex-col gap-2">
                                                    <div className="flex items-center gap-1">
                                                      <DragHandle
                                                        label={`Reordenar subtarea ${subtask.title || "sin título"}`}
                                                        onDragStart={(event) => {
                                                          event.dataTransfer.setData(
                                                            DRAG_SUBTASK_TYPE,
                                                            subtask.id,
                                                          );
                                                          event.dataTransfer.effectAllowed = "move";
                                                          setDraggingSubtaskId(subtask.id);
                                                        }}
                                                        onDragEnd={() => {
                                                          setDraggingSubtaskId(null);
                                                          setDragOverSubtaskId(null);
                                                        }}
                                                      />
                                                    <AutoGrowTextarea
                                                      ariaLabel="Título de la subtarea"
                                                      defaultValue={str(subtask.title)}
                                                      key={`sub-title-${subtask.id}-${subtask.status}-${subtask.url}-${subtask.objective}`}
                                                      onBlur={(e) => {
                                                        const title = e.target.value.trim();
                                                        if (!title) {
                                                          e.target.value = subtask.title;
                                                          toast.error(
                                                            t.tasks.toast.subtaskTitleRequired,
                                                          );
                                                          return;
                                                        }
                                                        if (title !== subtask.title) {
                                                          updateSubtask(
                                                            activity.id,
                                                            task.id,
                                                            subtask.id,
                                                            { title },
                                                            t.tasks.toast.subtaskUpdated,
                                                          );
                                                        }
                                                      }}
                                                      className={`min-w-0 flex-1 border border-transparent bg-transparent px-1 text-sm font-semibold outline-none hover:border-[color:var(--line)] focus:border-[color:var(--accent)] ${
                                                        subtask.status === "done"
                                                          ? "text-[color:var(--muted)] line-through"
                                                          : ""
                                                      }`}
                                                    />
                                                    </div>
                                                    <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center [&>button]:w-full sm:[&>button]:w-auto">
                                                      <select
                                                        aria-label={t.tasks.statusSubtask}
                                                        value={str(subtask.status) || "waiting"}
                                                        onChange={(e) =>
                                                          updateSubtask(
                                                            activity.id,
                                                            task.id,
                                                            subtask.id,
                                                            {
                                                              status: e.target
                                                                .value as TaskStatus,
                                                            },
                                                          )
                                                        }
                                                        className={`w-full min-w-0 border border-[color:var(--line)] px-2 py-1.5 text-xs font-semibold sm:w-auto sm:min-w-[10.5rem] ${
                                                          STATUS_STYLES[subtask.status] ||
                                                          STATUS_STYLES.waiting
                                                        }`}
                                                      >
                                                        {taskStatuses.map((item) => (
                                                          <option
                                                            key={item.value}
                                                            value={item.value}
                                                          >
                                                            {item.label}
                                                          </option>
                                                        ))}
                                                      </select>
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          removeSubtask(
                                                            activity.id,
                                                            task.id,
                                                            subtask.id,
                                                          )
                                                        }
                                                        className="text-xs font-semibold text-[color:var(--accent)]"
                                                      >
                                                        {t.common.remove}
                                                      </button>
                                                    </div>
                                                  </div>
                                                  <input
                                                    type="url"
                                                    placeholder={t.tasks.subtaskUrl}
                                                    defaultValue={str(subtask.url)}
                                                    key={`sub-url-${subtask.id}-${subtask.url}`}
                                                    onBlur={(e) => {
                                                      const url = e.target.value.trim();
                                                      if (url !== (subtask.url || "")) {
                                                        updateSubtask(
                                                          activity.id,
                                                          task.id,
                                                          subtask.id,
                                                          { url },
                                                        );
                                                      }
                                                    }}
                                                    className="w-full border border-[color:var(--line)] px-2 py-1.5 text-xs"
                                                  />
                                                  <textarea
                                                    aria-label={t.tasks.subtaskObjective}
                                                    placeholder={t.tasks.subtaskObjectivePlaceholder}
                                                    defaultValue={str(subtask.objective)}
                                                    key={`sub-objective-${subtask.id}-${subtask.objective}`}
                                                    onBlur={(e) => {
                                                      const objective = e.target.value.trim();
                                                      if (objective !== (subtask.objective || "")) {
                                                        updateSubtask(
                                                          activity.id,
                                                          task.id,
                                                          subtask.id,
                                                          { objective },
                                                        );
                                                      }
                                                    }}
                                                    rows={2}
                                                    className="w-full resize-y border border-[color:var(--line)] px-2 py-1.5 text-xs"
                                                  />
                                                  {subtask.url ? (
                                                    <a
                                                      href={subtask.url}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="inline-block text-xs font-semibold text-[color:var(--accent)]"
                                                    >
                                                      Abrir URL
                                                    </a>
                                                  ) : null}
                                                </li>
                                              );
                                              })}
                                            </ul>
                                            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                                              <AutoGrowTextarea
                                                value={str(newSubtaskDraft[task.id]?.title)}
                                                onChange={(value) =>
                                                  setNewSubtaskDraft((prev) => ({
                                                    ...prev,
                                                    [task.id]: {
                                                      title: value,
                                                      objective: prev[task.id]?.objective || "",
                                                      url: prev[task.id]?.url || "",
                                                    },
                                                  }))
                                                }
                                                placeholder={t.tasks.newSubtask}
                                                className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter" && !e.shiftKey) {
                                                    e.preventDefault();
                                                    addSubtask(activity.id, task.id);
                                                  }
                                                }}
                                              />
                                              <input
                                                value={str(newSubtaskDraft[task.id]?.objective)}
                                                onChange={(e) =>
                                                  setNewSubtaskDraft((prev) => ({
                                                    ...prev,
                                                    [task.id]: {
                                                      title: prev[task.id]?.title || "",
                                                      objective: e.target.value,
                                                      url: prev[task.id]?.url || "",
                                                    },
                                                  }))
                                                }
                                                placeholder={t.tasks.subtaskObjectivePlaceholder}
                                                className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                              />
                                              <input
                                                type="url"
                                                value={str(newSubtaskDraft[task.id]?.url)}
                                                onChange={(e) =>
                                                  setNewSubtaskDraft((prev) => ({
                                                    ...prev,
                                                    [task.id]: {
                                                      title: prev[task.id]?.title || "",
                                                      objective: prev[task.id]?.objective || "",
                                                      url: e.target.value,
                                                    },
                                                  }))
                                                }
                                                placeholder={t.common.urlOptional}
                                                className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    addSubtask(activity.id, task.id);
                                                  }
                                                }}
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  addSubtask(activity.id, task.id)
                                                }
                                                className="bg-[color:var(--accent)] px-4 py-2 text-sm font-semibold text-white"
                                              >
                                                {t.common.add}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                                  <AutoGrowTextarea
                                    value={str(newTaskDraft[activity.id]?.title)}
                                    onChange={(value) =>
                                      setNewTaskDraft((prev) => ({
                                        ...prev,
                                        [activity.id]: {
                                          title: value,
                                          objective: prev[activity.id]?.objective || "",
                                          url: prev[activity.id]?.url || "",
                                        },
                                      }))
                                    }
                                    placeholder={t.tasks.newTask}
                                    className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        addTask(activity.id);
                                      }
                                    }}
                                  />
                                  <input
                                    value={str(newTaskDraft[activity.id]?.objective)}
                                    onChange={(e) =>
                                      setNewTaskDraft((prev) => ({
                                        ...prev,
                                        [activity.id]: {
                                          title: prev[activity.id]?.title || "",
                                          objective: e.target.value,
                                          url: prev[activity.id]?.url || "",
                                        },
                                      }))
                                    }
                                    placeholder={t.tasks.taskObjectivePlaceholder}
                                    className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                  />
                                  <input
                                    type="url"
                                    value={str(newTaskDraft[activity.id]?.url)}
                                    onChange={(e) =>
                                      setNewTaskDraft((prev) => ({
                                        ...prev,
                                        [activity.id]: {
                                          title: prev[activity.id]?.title || "",
                                          objective: prev[activity.id]?.objective || "",
                                          url: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder={t.common.urlOptional}
                                    className="border border-[color:var(--line)] px-3 py-2 text-sm"
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        addTask(activity.id);
                                      }
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => addTask(activity.id)}
                                    className="bg-[color:var(--accent)] px-4 py-2 text-sm font-semibold text-white"
                                  >
                                    {t.common.add}
                                  </button>
                                </div>
                              </div>
                            )}
                          </article>
                        );
    });
  }

  if (loading) {
    return <div className="p-10 text-sm text-[color:var(--muted)]">{t.tasks.loading}</div>;
  }

  return (
    <div className="flex min-h-[100svh] min-w-0 flex-col bg-[color:var(--mist)]">
      <AdminPageHeader
        title={t.tasks.pageTitle}
        subtitle={saving ? t.common.saving : statusMsg || t.tasks.pageSubtitle}
        actions={
          <>
            <AdminLanguageSwitcher />
            <Link href="/admin" className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold">
              {t.common.panel}
            </Link>
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
            >
              {t.common.guidedAssistant}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {t.common.logout}
            </button>
          </>
        }
      />

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 overflow-x-hidden px-4 py-6 pb-12 md:px-8 md:py-8">
        <div className="mb-6 grid w-full grid-cols-2 gap-2 border border-[color:var(--line)] bg-white p-1 sm:flex sm:w-fit">
          <button
            type="button"
            onClick={() => setTab("tasks")}
            className={`px-4 py-2 text-sm font-semibold ${
              tab === "tasks" ? "bg-[color:var(--accent)] text-white" : ""
            }`}
          >
            {t.tasks.tabActivities}
          </button>
          <button
            type="button"
            onClick={() => setTab("team")}
            className={`px-4 py-2 text-sm font-semibold ${
              tab === "team" ? "bg-[color:var(--accent)] text-white" : ""
            }`}
          >
            {t.tasks.tabTeam}
          </button>
        </div>

        {tab === "team" ? (
          <section className="grid gap-6 lg:grid-cols-[340px_1fr]">
            <form onSubmit={(e) => void saveMember(e)} className="h-fit min-w-0 space-y-3 border border-[color:var(--line)] bg-white p-4 md:p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">
                  {editingMemberId ? t.tasks.editMember : t.tasks.newMember}
                </h2>
                {editingMemberId && (
                  <button
                    type="button"
                    onClick={cancelEditMember}
                    className="text-xs font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                  >
                    {t.common.cancel}
                  </button>
                )}
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadMemberPhoto(file);
                  e.target.value = "";
                }}
                className="block w-full text-xs"
              />
              <p className="text-[11px] text-[color:var(--muted)]">
                Formatos: JPG, PNG, WEBP o GIF (máx. 10MB).
              </p>
              {memberForm.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={memberForm.photo} alt="" className="h-24 w-24 object-cover" />
              ) : null}
              <input
                required
                placeholder={t.tasks.memberName}
                value={str(memberForm.name)}
                onChange={(e) =>
                  setMemberForm((p) => ({ ...emptyMemberForm, ...p, name: e.target.value }))
                }
                className="w-full border border-[color:var(--line)] px-3 py-2 text-sm"
              />
              <input
                placeholder={t.tasks.memberRole}
                value={str(memberForm.role)}
                onChange={(e) =>
                  setMemberForm((p) => ({ ...emptyMemberForm, ...p, role: e.target.value }))
                }
                className="w-full border border-[color:var(--line)] px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder={t.tasks.memberEmail}
                value={str(memberForm.email)}
                onChange={(e) =>
                  setMemberForm((p) => ({ ...emptyMemberForm, ...p, email: e.target.value }))
                }
                className="w-full border border-[color:var(--line)] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                    Indicativo
                  </span>
                  <select
                    value={memberForm.phoneCountryCode || "+57"}
                    onChange={(e) =>
                      setMemberForm((p) => ({
                        ...emptyMemberForm,
                        ...p,
                        phoneCountryCode: e.target.value,
                      }))
                    }
                    className="w-full border border-[color:var(--line)] px-2 py-2 text-sm"
                  >
                    {PHONE_COUNTRY_CODES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                    {t.tasks.memberPhone}
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="3001234567"
                    value={str(memberForm.phone)}
                    onChange={(e) =>
                      setMemberForm((p) => ({
                        ...emptyMemberForm,
                        ...p,
                        phone: e.target.value.replace(/\D/g, ""),
                      }))
                    }
                    className="w-full border border-[color:var(--line)] px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[color:var(--muted)]">
                Se usará para recordatorios diarios de tareas pendientes por WhatsApp.
              </p>
              {isAdmin && (
                <p className="border border-[color:var(--line)] bg-[color:var(--mist)] p-3 text-xs text-[color:var(--muted)]">
                  El acceso al panel usa contraseñas compartidas por rol. El administrador puede
                  cambiarlas en el panel principal.
                </p>
              )}
              <button
                type="submit"
                disabled={uploadingPhoto}
                className="w-full bg-[color:var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {editingMemberId ? t.common.saveChanges : t.tasks.addMember}
              </button>
            </form>

            <div className="border border-[color:var(--line)] bg-white">
              {board.members.length === 0 ? (
                <p className="p-6 text-sm text-[color:var(--muted)]">Aún no hay integrantes.</p>
              ) : (
                <ul className="divide-y divide-[color:var(--line)]">
                  {board.members.map((member) => (
                    <li key={member.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <MemberAvatar name={member.name} photo={member.photo} size="md" />
                        <div className="min-w-0">
                          <p className="font-semibold">{member.name}</p>
                          <p className="text-sm text-[color:var(--muted)]">
                            {member.role || "Sin cargo"}
                            {member.email ? ` · ${member.email}` : ""}
                          </p>
                          <p className="mt-0.5 text-xs text-[color:var(--muted)]">
                            {formatMemberPhone(member)
                              ? `WhatsApp: ${formatMemberPhone(member)}`
                              : "Sin teléfono registrado"}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-[color:var(--ink)]">
                            {pendingBankCountByMember[member.id] || 0} {t.tasks.memberBankCount}
                          </p>
                          <label className="mt-2 inline-flex cursor-pointer text-xs font-semibold text-[color:var(--accent)]">
                            {member.photo ? "Cambiar foto" : "Subir foto"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void updateMemberPhoto(member.id, file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={() => startEditMember(member)}
                          className="text-xs font-semibold text-[color:var(--ink)]"
                        >
                          {editingMemberId === member.id ? "…" : t.common.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeMember(member.id)}
                          className="text-xs font-semibold text-[color:var(--accent)]"
                        >
                          {t.common.delete}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="border border-[color:var(--line)] bg-white p-4 md:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h1 className="break-words font-[family-name:var(--font-display)] text-2xl font-bold text-[color:var(--ink)] [overflow-wrap:anywhere] md:text-3xl">
                    {t.tasks.visualizeTeam}
                  </h1>
                  <p className="mt-1 text-sm text-[color:var(--muted)]">{t.tasks.pageSubtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={openCreateModal}
                  disabled={board.members.length === 0}
                  className="w-full shrink-0 bg-[color:var(--accent)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
                >
                  {t.tasks.newActivity}
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-1 bg-[color:var(--mist)] p-1 sm:grid-cols-5">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`px-3 py-2 text-center text-xs font-semibold ${
                    viewMode === "list" ? "bg-[color:var(--accent)] text-white" : "bg-white"
                  }`}
                >
                  {t.tasks.viewList}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("gantt")}
                  className={`px-3 py-2 text-center text-xs font-semibold ${
                    viewMode === "gantt" ? "bg-[color:var(--accent)] text-white" : "bg-white"
                  }`}
                >
                  {t.tasks.viewGantt}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("reports")}
                  className={`px-3 py-2 text-center text-xs font-semibold ${
                    viewMode === "reports" ? "bg-[color:var(--accent)] text-white" : "bg-white"
                  }`}
                >
                  {t.tasks.viewReports}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("bank")}
                  className={`px-3 py-2 text-center text-xs font-semibold ${
                    viewMode === "bank" ? "bg-[color:var(--accent)] text-white" : "bg-white"
                  }`}
                >
                  {t.tasks.viewBank}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("history")}
                  className={`col-span-2 px-3 py-2 text-center text-xs font-semibold sm:col-span-1 ${
                    viewMode === "history" ? "bg-[color:var(--accent)] text-white" : "bg-white"
                  }`}
                >
                  {t.tasks.viewHistory}
                  {completedActivities.length > 0 ? (
                    <span className="ml-1 opacity-80">({completedActivities.length})</span>
                  ) : null}
                </button>
              </div>
            </div>

            {board.members.length === 0 ? (
              <div className="border border-[color:var(--line)] bg-white p-8 text-center">
                <p className="text-[color:var(--muted)]">
                  Primero crea integrantes en la pestaña Equipo.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("team")}
                  className="mt-4 text-sm font-semibold text-[color:var(--accent)]"
                >
                  {t.tasks.tabTeam}
                </button>
              </div>
            ) : viewMode === "reports" ? (
              <TasksReports
                members={board.members}
                activities={sortActivitiesByPriority(
                  activityPriorityFilter === "all"
                    ? activeActivities
                    : activeActivities.filter(
                        (activity) =>
                          normalizeBankPriority(activity.priority) === activityPriorityFilter,
                      ),
                )}
                bank={board.bank || []}
                onOpenActivity={openActivityFromReport}
                onOpenBankItem={openBankItemFromReport}
              />
            ) : viewMode === "history" ? (
              <TasksHistory
                members={board.members}
                activities={
                  activityPriorityFilter === "all"
                    ? completedActivities
                    : completedActivities.filter(
                        (activity) =>
                          normalizeBankPriority(activity.priority) === activityPriorityFilter,
                      )
                }
                selectedMemberId={selectedMemberId}
              >
                {(filtered) => (
                  <div className="grid gap-3">{renderActivityCards(filtered)}</div>
                )}
              </TasksHistory>
            ) : (
              <>
                <div className="border border-[color:var(--line)] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                    {t.tasks.tabTeam}
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setSelectedMemberId("all")}
                    className={`flex h-full min-w-0 items-center gap-3 border px-3 py-3 text-left transition-colors ${
                      selectedMemberId === "all"
                        ? "border-[color:var(--accent)] bg-[#fff1f4]"
                        : "border-[color:var(--line)] bg-[color:var(--mist)]"
                    }`}
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--ink)] text-sm font-bold text-white">
                      {board.members.length}
                    </span>
                    <span className="min-w-0">
                      <span className="block break-words font-[family-name:var(--font-display)] text-sm font-bold [overflow-wrap:anywhere]">
                        {t.tasks.filterAllTeam}
                      </span>
                      <span className="mt-0.5 block text-xs text-[color:var(--muted)]">
                        {activeActivities.length} {t.tasks.filterActive}
                      </span>
                      <span className="block text-xs text-[color:var(--muted)]">
                        {pendingBankTotal} {t.tasks.filterInBank}
                      </span>
                    </span>
                  </button>

                  {board.members.map((member) => {
                    const activeCount = activeActivityCountByMember[member.id] || 0;
                    const bankCount = pendingBankCountByMember[member.id] || 0;
                    const active = selectedMemberId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedMemberId(member.id)}
                        className={`flex h-full min-w-0 items-center gap-3 border px-3 py-3 text-left transition-colors ${
                          active
                            ? "border-[color:var(--accent)] bg-[#fff1f4]"
                            : "border-[color:var(--line)] bg-white"
                        }`}
                      >
                        <MemberAvatar name={member.name} photo={member.photo} size="md" />
                        <span className="min-w-0">
                          <span className="block break-words font-[family-name:var(--font-display)] text-sm font-bold [overflow-wrap:anywhere]">
                            {member.name}
                          </span>
                          <span className="mt-0.5 block text-xs text-[color:var(--muted)]">
                            {activeCount} {t.tasks.filterActive}
                          </span>
                          <span className="block text-xs text-[color:var(--muted)]">
                            {bankCount} {t.tasks.filterInBank}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  </div>
                </div>

                {viewMode !== "bank" ? (
                  <div className="space-y-3 border border-[color:var(--line)] bg-white p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <span className="w-24 shrink-0 pt-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                      {t.common.status}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStatus("all")}
                    className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selectedStatus === "all"
                        ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                        : "border-[color:var(--line)] bg-white text-[color:var(--ink)]"
                    }`}
                  >
                    {t.tasks.filterAllStatuses}
                  </button>
                  {taskStatuses.map(({ value: status, label }) => {
                    const active = selectedStatus === status;
                    const count = board.activities.filter((a) => {
                      const matchesMember =
                        selectedMemberId === "all" ||
                        (a.assigneeIds || []).includes(selectedMemberId);
                      return matchesMember && a.status === status;
                    }).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setSelectedStatus(status)}
                        className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-transparent text-white"
                            : "border-[color:var(--line)] bg-white text-[color:var(--ink)]"
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: statusColors[status].bg,
                              }
                            : undefined
                        }
                      >
                        {label}
                        <span
                          className={`ml-1.5 ${active ? "opacity-80" : "text-[color:var(--muted)]"}`}
                        >
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                    </div>
                  </div>
                <div className="flex flex-col gap-2 border-t border-[color:var(--line)] pt-3 sm:flex-row sm:items-start">
                  <span className="w-24 shrink-0 pt-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                    {t.tasks.bankPriority}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                  {(
                    [
                      ["all", t.tasks.bankPriorityAll],
                      ["urgent", t.tasks.bankPriorityUrgent],
                      ["medium", t.tasks.bankPriorityMedium],
                      ["low", t.tasks.bankPriorityLow],
                    ] as const
                  ).map(([value, label]) => {
                    const active = activityPriorityFilter === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setActivityPriorityFilter(value)}
                        className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          value === "all"
                            ? active
                              ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                              : "border-[color:var(--line)] bg-white text-[color:var(--ink)]"
                            : bankPriorityClass(value, active)
                        }`}
                      >
                        {label}
                        <span
                          className={`ml-1.5 ${active ? "opacity-80" : "text-[color:var(--muted)]"}`}
                        >
                          ({activityPriorityCounts[value]})
                        </span>
                      </button>
                    );
                  })}
                  </div>
                </div>
                </div>
                ) : null}

                {viewMode === "bank" ? (
                  <div className="space-y-5">
                    <div className="border border-[color:var(--line)] bg-white p-5 md:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[color:var(--ink)]">
                            {t.tasks.bankTitle}
                          </h2>
                          <p className="mt-1 text-sm text-[color:var(--muted)]">
                            {t.tasks.bankWhatToCreate}
                            {selectedMember
                              ? ` ${t.tasks.bankFor}: ${selectedMember.name}.`
                              : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={printBankIdeas}
                          className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold text-[color:var(--ink)]"
                        >
                          {t.tasks.bankPrint}
                        </button>
                      </div>

                      <form onSubmit={(e) => void addBankItem(e)} className="mt-5 grid gap-3">
                        {selectedMemberId === "all" ? (
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                              {t.tasks.bankOwner}
                            </span>
                            <select
                              value={bankOwnerId}
                              onChange={(e) => setBankOwnerId(e.target.value)}
                              className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
                            >
                              <option value="">Selecciona integrante…</option>
                              {board.members.map((member) => (
                                <option key={member.id} value={member.id}>
                                  {member.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : null}
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                            {t.tasks.bankWhatToCreate}
                          </span>
                          <AutoGrowTextarea
                            value={bankTitle}
                            onChange={setBankTitle}
                            placeholder="Ej: Preparar lanzamiento del programa"
                            ariaLabel={t.tasks.bankWhatToCreate}
                            className="border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                            {t.tasks.bankNotes} ({t.common.optional})
                          </span>
                          <textarea
                            value={bankNotes}
                            onChange={(e) => {
                              bankDraftRef.current = {
                                ...bankDraftRef.current,
                                notes: e.target.value,
                              };
                              setBankNotes(e.target.value);
                            }}
                            rows={3}
                            placeholder="Qué implica, materiales, dependencias…"
                            className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
                          />
                        </label>
                        <div className="space-y-2">
                          <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                            {t.tasks.bankPriority}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                ["urgent", t.tasks.bankPriorityUrgent],
                                ["medium", t.tasks.bankPriorityMedium],
                                ["low", t.tasks.bankPriorityLow],
                              ] as const
                            ).map(([value, label]) => (
                              <button
                                key={value}
                                type="button"
                                onClick={() => {
                                  bankDraftRef.current = {
                                    ...bankDraftRef.current,
                                    priority: value,
                                  };
                                  setBankPriority(value);
                                }}
                                className={`border px-3 py-2 text-xs font-semibold ${bankPriorityClass(value, bankPriority === value)}`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <BankCollaboratorPicker
                          members={board.members.filter(
                            (member) =>
                              member.id !==
                              (selectedMemberId !== "all" ? selectedMemberId : bankOwnerId),
                          )}
                          selectedIds={bankCollaboratorIds}
                          onToggle={(memberId) =>
                            setBankCollaboratorIds((prev) => toggleId(prev, memberId))
                          }
                          label={t.tasks.bankCollaborators}
                          hint={t.tasks.bankCollaboratorsHint}
                        />
                        <div className="space-y-2">
                          <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                            {t.common.visibility}
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setBankVisibility("public")}
                              className={`border px-3 py-2 text-xs font-semibold ${
                                bankVisibility === "public"
                                  ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                                  : "border-[color:var(--line)]"
                              }`}
                            >
                              {t.common.public}
                            </button>
                            <button
                              type="button"
                              onClick={() => setBankVisibility("private")}
                              className={`border px-3 py-2 text-xs font-semibold ${
                                bankVisibility === "private"
                                  ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                                  : "border-[color:var(--line)]"
                              }`}
                            >
                              {t.common.private}
                            </button>
                          </div>
                          {bankVisibility === "private" ? (
                            <PrivateItemSetupFields
                              values={bankPrivateSetup}
                              onChange={setBankPrivateSetup}
                              questionKeys={bankPrivateSetup.questionKeys}
                            />
                          ) : null}
                        </div>
                        <button
                          type="submit"
                          disabled={saving}
                          className="justify-self-start bg-[color:var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {t.tasks.bankAdd}
                        </button>
                      </form>
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                          {t.tasks.bankPriority}
                        </span>
                        {(
                          [
                            ["all", t.tasks.bankPriorityAll],
                            ["urgent", t.tasks.bankPriorityUrgent],
                            ["medium", t.tasks.bankPriorityMedium],
                            ["low", t.tasks.bankPriorityLow],
                          ] as const
                        ).map(([value, label]) => {
                          const active = bankPriorityFilter === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setBankPriorityFilter(value)}
                              className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                value === "all"
                                  ? active
                                    ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                                    : "border-[color:var(--line)] bg-white text-[color:var(--ink)]"
                                  : bankPriorityClass(value, active)
                              }`}
                            >
                              {label}
                              <span
                                className={`ml-1.5 ${active ? "opacity-80" : "text-[color:var(--muted)]"}`}
                              >
                                ({bankPriorityCounts[value]})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <h3 className="text-sm font-bold text-[color:var(--ink)]">
                        {t.tasks.bankPending} ({pendingBank.length})
                      </h3>
                      {pendingBank.length === 0 ? (
                        <div className="border border-dashed border-[color:var(--line)] bg-white p-6 text-sm text-[color:var(--muted)]">
                          {pendingBankAll.length === 0 ? (
                            <>
                              {t.tasks.bankEmpty}
                              {selectedMember
                                ? ` ${t.tasks.bankEmptyFor} ${selectedMember.name}`
                                : ""}
                              .
                            </>
                          ) : (
                            t.tasks.bankFilterEmpty
                          )}
                        </div>
                      ) : (
                        pendingBank.map((item) => {
                          if (
                            item.visibility === "private" &&
                            !isPrivateContentVisible(
                              "bank",
                              item.id,
                              Boolean(item.title.trim() || item.notes.trim()),
                            )
                          ) {
                            return (
                              <div id={`bank-item-${item.id}`} key={item.id}>
                                <PrivateLockedCard
                                  kind="idea"
                                  onUnlock={() =>
                                    setUnlockTarget({
                                      itemType: "bank",
                                      itemId: item.id,
                                    })
                                  }
                                />
                              </div>
                            );
                          }

                          const owner = board.members.find(
                            (member) =>
                              member.id ===
                              resolveBankItemOwnerId(
                                item,
                                new Set(board.members.map((entry) => entry.id)),
                              ),
                          );
                          const isEditing = editingBankId === item.id;
                          const isViewing = viewingBankId === item.id;
                          return (
                            <article
                              id={`bank-item-${item.id}`}
                              key={item.id}
                              className="border border-[color:var(--line)] bg-white p-4 md:p-5"
                            >
                              {isEditing ? (
                                <div className="space-y-3">
                                  <label className="block space-y-1">
                                    <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                                      {t.common.title}
                                    </span>
                                    <AutoGrowTextarea
                                      value={editingBankTitle}
                                      onChange={(value) => {
                                        editingBankDraftRef.current = {
                                          ...editingBankDraftRef.current,
                                          title: value,
                                        };
                                        setEditingBankTitle(value);
                                      }}
                                      ariaLabel={t.common.title}
                                      className="border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                                      {t.tasks.bankNotes}
                                    </span>
                                    <textarea
                                      value={editingBankNotes}
                                      onChange={(e) => {
                                        editingBankDraftRef.current = {
                                          ...editingBankDraftRef.current,
                                          notes: e.target.value,
                                        };
                                        setEditingBankNotes(e.target.value);
                                      }}
                                      rows={3}
                                      className="w-full border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                    />
                                  </label>
                                  <div className="space-y-2">
                                    <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                                      {t.tasks.bankPriority}
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      {(
                                        [
                                          ["urgent", t.tasks.bankPriorityUrgent],
                                          ["medium", t.tasks.bankPriorityMedium],
                                          ["low", t.tasks.bankPriorityLow],
                                        ] as const
                                      ).map(([value, label]) => (
                                        <button
                                          key={value}
                                          type="button"
                                          onClick={() => {
                                            editingBankDraftRef.current = {
                                              ...editingBankDraftRef.current,
                                              priority: value,
                                            };
                                            setEditingBankPriority(value);
                                          }}
                                          className={`border px-3 py-2 text-xs font-semibold ${bankPriorityClass(value, editingBankPriority === value)}`}
                                        >
                                          {label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <BankCollaboratorPicker
                                    members={board.members.filter(
                                      (member) => member.id !== item.ownerId,
                                    )}
                                    selectedIds={editingBankCollaboratorIds}
                                    onToggle={(memberId) =>
                                      setEditingBankCollaboratorIds((prev) => {
                                        const next = toggleId(prev, memberId);
                                        editingBankDraftRef.current = {
                                          ...editingBankDraftRef.current,
                                          collaboratorIds: next,
                                        };
                                        return next;
                                      })
                                    }
                                    label={t.tasks.bankCollaborators}
                                    hint={t.tasks.bankCollaboratorsHint}
                                  />
                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void saveBankItemEdit(item.id)}
                                      disabled={saving}
                                      className="bg-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                    >
                                      {t.common.save}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelEditBankItem}
                                      className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                    >
                                      {t.common.cancel}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <p className="break-words font-[family-name:var(--font-display)] text-base font-bold text-[color:var(--ink)] [overflow-wrap:anywhere]">
                                        {item.title}
                                      </p>
                                      <span
                                        className={`mt-1 inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${bankPriorityClass(normalizeBankPriority(item.priority), true)}`}
                                      >
                                        {bankPriorityLabel(normalizeBankPriority(item.priority))}
                                      </span>
                                      {item.visibility === "private" ? (
                                        <span className="mt-1 ml-2 inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-[#1e293b] text-white">
                                          {t.common.private}
                                        </span>
                                      ) : null}
                                      {!isViewing && item.notes ? (
                                        <p className="mt-1 text-sm text-[color:var(--muted)] line-clamp-2">
                                          {item.notes}
                                        </p>
                                      ) : null}
                                      <p className="mt-2 text-xs text-[color:var(--muted)]">
                                        {owner ? `${t.tasks.bankFor}: ${owner.name}` : t.tasks.bankNoOwner}
                                        {(() => {
                                          const extraNames = (item.suggestedAssigneeIds || [])
                                            .filter((id) => id && id !== item.ownerId)
                                            .map(
                                              (id) =>
                                                board.members.find((member) => member.id === id)
                                                  ?.name,
                                            )
                                            .filter((name): name is string => Boolean(name));
                                          if (!extraNames.length) return null;
                                          return ` · ${t.tasks.bankAlsoWith}: ${extraNames.join(", ")}`;
                                        })()}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {item.visibility === "private" &&
                                      isPrivateContentVisible(
                                        "bank",
                                        item.id,
                                        Boolean(item.title.trim() || item.notes.trim()),
                                      ) ? (
                                        <PrivateLockButton
                                          locked={false}
                                          onClick={() => relockPrivateItem("bank", item.id)}
                                          label={t.private.lockAgain}
                                        />
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingBankId(null);
                                          setViewingBankId(isViewing ? null : item.id);
                                        }}
                                        className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                      >
                                        {isViewing ? t.common.hide : t.common.view}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => startEditBankItem(item)}
                                        className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                                      >
                                        {t.common.edit}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => startConvertBankItem(item)}
                                        className="bg-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
                                      >
                                        {t.tasks.createFromBank}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void removeBankItem(item.id)}
                                        className="border border-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)]"
                                      >
                                        {t.common.delete}
                                      </button>
                                    </div>
                                  </div>
                                  {isViewing ? (
                                    <div className="mt-4 border-t border-[color:var(--line)] pt-4 text-sm">
                                      {item.notes ? (
                                        <p className="whitespace-pre-wrap text-[color:var(--ink)]">
                                          {item.notes}
                                        </p>
                                      ) : (
                                        <p className="text-[color:var(--muted)]">
                                          {t.common.noNotes}
                                        </p>
                                      )}
                                      <p className="mt-3 text-xs text-[color:var(--muted)]">
                                        {t.common.created}:{" "}
                                        {new Date(item.createdAt).toLocaleDateString("es-CO")}
                                        {item.updatedAt !== item.createdAt
                                          ? ` · ${t.common.updated}: ${new Date(item.updatedAt).toLocaleDateString("es-CO")}`
                                          : ""}
                                      </p>
                                    </div>
                                  ) : null}
                                </>
                              )}
                            </article>
                          );
                        })
                      )}
                    </div>

                    {convertedBank.length > 0 ? (
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[color:var(--ink)]">
                          {t.tasks.bankConverted} ({convertedBank.length})
                        </h3>
                        {convertedBank.map((item) =>
                          item.visibility === "private" &&
                          !isPrivateContentVisible(
                            "bank",
                            item.id,
                            Boolean(item.title.trim() || item.notes.trim()),
                          ) ? (
                            <PrivateLockedCard
                              key={item.id}
                              kind="idea"
                              onUnlock={() =>
                                setUnlockTarget({
                                  itemType: "bank",
                                  itemId: item.id,
                                })
                              }
                            />
                          ) : (
                          <article
                            key={item.id}
                            className="border border-[color:var(--line)] bg-[color:var(--mist)] px-4 py-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="break-words text-sm font-semibold text-[color:var(--ink)] line-through opacity-70 [overflow-wrap:anywhere]">
                                  {item.title || t.tasks.privateIdea}
                                </p>
                                <p className="text-xs text-[color:var(--muted)]">
                                  Convertida en actividad
                                </p>
                              </div>
                              {item.visibility === "private" ? (
                                <PrivateLockButton
                                  locked={false}
                                  onClick={() => relockPrivateItem("bank", item.id)}
                                  label={t.private.lockAgain}
                                />
                              ) : null}
                            </div>
                          </article>
                          ),
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <>
                {(selectedMember || selectedStatusLabel) && (
                  <p className="text-sm text-[color:var(--muted)]">
                    Mostrando{" "}
                    {selectedStatusLabel ? (
                      <>
                        actividades en{" "}
                        <span className="font-semibold text-[color:var(--ink)]">
                          {selectedStatusLabel}
                        </span>
                      </>
                    ) : (
                      "actividades"
                    )}
                    {selectedMember ? (
                      <>
                        {" "}
                        de{" "}
                        <span className="font-semibold text-[color:var(--ink)]">
                          {selectedMember.name}
                        </span>
                      </>
                    ) : null}
                    {" · "}
                    {filteredActivities.length}{" "}
                    {filteredActivities.length === 1 ? "resultado" : "resultados"}
                  </p>
                )}

                {viewMode === "gantt" ? (
                  <TasksGantt
                    members={
                      selectedMemberId === "all"
                        ? board.members
                        : board.members.filter((m) => m.id === selectedMemberId)
                    }
                    activities={filteredActivities}
                    onOpenActivity={openActivityFromReport}
                  />
                ) : (
                  <div className="grid gap-3">
                    {filteredActivities.length === 0 ? (
                      <div className="border border-[color:var(--line)] bg-white p-8 text-center">
                        <p className="text-[color:var(--muted)]">
                          {activityPriorityFilter === "all"
                            ? "No hay actividades abiertas en esta vista."
                            : t.tasks.activityFilterEmpty}
                        </p>
                        {completedActivities.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setViewMode("history")}
                            className="mt-3 text-sm font-semibold text-[color:var(--accent)]"
                          >
                            Ver historial ({completedActivities.length} terminadas)
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={openCreateModal}
                            className="mt-3 text-sm font-semibold text-[color:var(--accent)]"
                          >
                            Crear una actividad
                          </button>
                        )}
                      </div>
                    ) : (
                      renderActivityCards(filteredActivities)
                    )}
                  </div>
                )}
                  </>
                )}
              </>
            )}
          </section>
        )}
      </main>

      <AdminFooter />

      <TasksAssistant
        open={assistantOpen}
        members={board.members}
        activities={board.activities}
        bank={
          selectedMemberId === "all"
            ? board.bank || []
            : (board.bank || []).filter((item) =>
                ideaBelongsToMemberBank(item, selectedMemberId),
              )
        }
        saving={saving}
        defaultAssigneeId={
          selectedMemberId !== "all" ? selectedMemberId : sessionMemberId || undefined
        }
        onClose={() => setAssistantOpen(false)}
        onCreate={handleAssistantCreate}
        onConvertFromBank={handleAssistantConvertFromBank}
        onUpdate={handleAssistantUpdate}
      />

      {showCreateModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/40 p-4 sm:p-8">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-activity-title"
            onSubmit={(e) => void createActivity(e)}
            className="mx-auto w-full max-w-md space-y-4 border border-[color:var(--line)] bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="create-activity-title" className="font-[family-name:var(--font-display)] text-xl font-bold">
                  {convertingBankId ? t.tasks.newActivityFromBank : t.tasks.newActivityTitle}
                </h2>
                <p className="mt-1 text-sm text-[color:var(--muted)]">
                  {convertingBankId
                    ? t.tasks.newActivityFromBankDesc
                    : t.tasks.newActivityDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConvertingBankId(null);
                  setShowCreateModal(false);
                }}
                className="text-sm font-semibold text-[color:var(--muted)]"
              >
                {t.common.close}
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.activityGoal}
              </span>
              <AutoGrowTextarea
                required
                value={newTitle}
                onChange={setNewTitle}
                placeholder={t.tasks.activityGoalPlaceholder}
                ariaLabel={t.tasks.activityGoal}
                className="border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.activityObjective}
              </span>
              <p className="text-xs text-[color:var(--muted)]">{t.tasks.activityObjectiveHint}</p>
              <textarea
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder={t.tasks.activityObjectivePlaceholder}
                rows={3}
                className="w-full resize-y border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.bankPriority}
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["urgent", t.tasks.bankPriorityUrgent],
                    ["medium", t.tasks.bankPriorityMedium],
                    ["low", t.tasks.bankPriorityLow],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setNewPriority(value)}
                    className={`border px-3 py-2 text-xs font-semibold ${bankPriorityClass(value, newPriority === value)}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.common.visibility}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNewVisibility("public")}
                  className={`border px-3 py-2 text-xs font-semibold ${
                    newVisibility === "public"
                      ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                      : "border-[color:var(--line)]"
                  }`}
                >
                  {t.common.public}
                </button>
                <button
                  type="button"
                  onClick={() => setNewVisibility("private")}
                  className={`border px-3 py-2 text-xs font-semibold ${
                    newVisibility === "private"
                      ? "border-[color:var(--accent)] bg-[#fff1f4] text-[color:var(--accent)]"
                      : "border-[color:var(--line)]"
                  }`}
                >
                  {t.common.private}
                </button>
              </div>
              {newVisibility === "private" ? (
                convertingBankId &&
                (board.bank || []).find((item) => item.id === convertingBankId)?.visibility ===
                  "private" ? (
                  <p className="text-xs text-[color:var(--muted)]">
                    {t.tasks.keepPrivateKey}
                  </p>
                ) : (
                  <PrivateItemSetupFields
                    values={newPrivateSetup}
                    onChange={setNewPrivateSetup}
                    questionKeys={newPrivateSetup.questionKeys}
                  />
                )
              ) : null}
            </div>

            <div className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.whoDoesIt}
              </span>
              <p className="text-xs text-[color:var(--muted)]">
                {t.tasks.whoDoesItHint}
                {newAssigneeIds.length > 0
                  ? ` · ${newAssigneeIds.length} ${t.tasks.selectedCount}`
                  : ""}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {board.members.map((member) => {
                  const active = newAssigneeIds.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleNewAssignee(member.id)}
                      className={`flex items-center gap-2 border px-3 py-2 text-left ${
                        active
                          ? "border-[color:var(--accent)] bg-[#fff1f4]"
                          : "border-[color:var(--line)]"
                      }`}
                    >
                      <MemberAvatar name={member.name} photo={member.photo} />
                      <span className="text-sm font-semibold">{member.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.activityStart}
              </span>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => {
                  const start = e.target.value;
                  setNewDate(start);
                  if (newEndDate < start) setNewEndDate(start);
                }}
                className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.activityEnd}
              </span>
              <input
                type="date"
                required
                value={newEndDate}
                min={newDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.firstTask}
              </span>
              <input
                value={newFirstTask}
                onChange={(e) => setNewFirstTask(e.target.value)}
                placeholder="Déjalo vacío si solo quieres la actividad"
                className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
              />
            </label>

            {newFirstTask.trim() ? (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                    {t.tasks.taskUrl}
                  </span>
                  <input
                    type="url"
                    value={newFirstTaskUrl}
                    onChange={(e) => setNewFirstTaskUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                    {t.tasks.firstSubtask}
                  </span>
                  <input
                    value={newFirstSubtask}
                    onChange={(e) => setNewFirstSubtask(e.target.value)}
                    placeholder="Una subtarea concreta dentro de la tarea"
                    className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
                  />
                </label>
                {newFirstSubtask.trim() ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold uppercase text-[color:var(--muted)]">
                      {t.tasks.subtaskUrl}
                    </span>
                    <input
                      type="url"
                      value={newFirstSubtaskUrl}
                      onChange={(e) => setNewFirstSubtaskUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
                    />
                  </label>
                ) : null}
              </>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[color:var(--accent)] py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {t.tasks.createFromBank}
            </button>
          </form>
        </div>
      )}

      <DeliveryUrlsModal
        key={completeActivityId || "delivery-closed"}
        open={Boolean(completeActivityId)}
        title={
          board.activities.find((item) => item.id === completeActivityId)?.title ||
          "Actividad"
        }
        initialProcessUrl={
          board.activities.find((item) => item.id === completeActivityId)
            ?.processUrl || ""
        }
        initialDeliverableUrl={
          board.activities.find((item) => item.id === completeActivityId)
            ?.deliverableUrl || ""
        }
        saving={saving}
        onClose={() => setCompleteActivityId(null)}
        onSave={saveDeliveryUrls}
      />

      <ReviewMessageModal
        open={Boolean(reviewModalActivityId)}
        activity={
          reviewModalActivityId
            ? board.activities.find((item) => item.id === reviewModalActivityId) || null
            : null
        }
        members={board.members}
        sessionMemberId={sessionMemberId}
        sessionName={sessionName}
        onClose={closeReviewModal}
        onSent={(message) => {
          if (reviewModalActivityId) saveReviewMessage(reviewModalActivityId, message);
        }}
      />

      <PrivateItemUnlockModal
        open={Boolean(unlockTarget)}
        itemType={unlockTarget?.itemType || "activity"}
        itemId={unlockTarget?.itemId || ""}
        onClose={() => setUnlockTarget(null)}
        onUnlocked={applyPrivateReveal}
      />

      {dateExtensionModal ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="date-extension-title"
            className="w-full max-w-lg border border-[color:var(--line)] bg-white p-5 shadow-lg sm:p-6"
          >
            <h2
              id="date-extension-title"
              className="font-[family-name:var(--font-display)] text-lg font-bold"
            >
              {t.tasks.dateExtensionTitle}
            </h2>
            <p className="mt-2 text-sm text-[color:var(--muted)]">
              {t.tasks.dateExtensionQuestion}
            </p>
            <p className="mt-3 text-sm font-semibold text-[color:var(--ink)]">
              {formatAdmin(t.tasks.dateExtensionFromTo, {
                from: formatShortDate(dateExtensionModal.previousDate),
                to: formatShortDate(dateExtensionModal.newDate),
              })}
            </p>
            <label className="mt-4 block space-y-1 text-sm">
              <span className="text-[10px] font-semibold uppercase text-[color:var(--muted)]">
                {t.tasks.dateExtensionReasonLabel}
              </span>
              <textarea
                value={dateExtensionReason}
                onChange={(e) => setDateExtensionReason(e.target.value)}
                placeholder={t.tasks.dateExtensionReasonPlaceholder}
                rows={4}
                className="w-full border border-[color:var(--line)] px-3 py-2.5 text-sm"
                autoFocus
              />
            </label>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={cancelDateExtension}
                className="border border-[color:var(--line)] px-4 py-2 text-sm font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={confirmDateExtension}
                disabled={saving}
                className="bg-[color:var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {t.tasks.dateExtensionConfirm}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
