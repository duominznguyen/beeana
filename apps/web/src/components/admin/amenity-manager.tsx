"use client";

import {
  AMENITY_NAME_MAX_LENGTH,
  createAmenityGroupSchema,
  createAmenitySchema,
  updateAmenityGroupSchema,
  updateAmenitySchema,
  type AdminAmenity,
  type AdminAmenityGroup,
} from "@beeana/shared";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EyeIcon,
  EyeOffIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { iconNames } from "lucide-react/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { AmenityIcon } from "@/components/listing/amenity-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api/client";
import { useValidationMessage } from "@/lib/forms/messages";
import { useJsonForm } from "@/lib/forms/use-json-form";
import { localized } from "@/lib/listings/localized";
import { cn } from "@/lib/utils";

type Groups = AdminAmenityGroup[];

/** Số icon hiện trong ô chọn mỗi lần (tìm để thu hẹp) */
const ICON_RESULTS = 48;
/** Gợi ý khi chưa gõ gì: icon hay dùng cho tiện nghi */
const SUGGESTED_ICONS = [
  "wifi",
  "tv",
  "snowflake",
  "fan",
  "flame",
  "utensils",
  "cooking-pot",
  "refrigerator",
  "microwave",
  "coffee",
  "washing-machine",
  "shirt",
  "bath",
  "shower-head",
  "bed-double",
  "sofa",
  "car",
  "bike",
  "waves",
  "dumbbell",
  "trees",
  "mountain",
  "baby",
  "dog",
  "cigarette-off",
  "key-round",
  "lock",
  "shield-check",
  "cctv",
  "fire-extinguisher",
  "heart-pulse",
  "laptop",
  "gamepad-2",
  "music",
  "sun",
  "umbrella",
];

function moved(ids: string[], index: number, delta: number): string[] {
  const next = [...ids];
  [next[index], next[index + delta]] = [next[index + delta], next[index]];
  return next;
}

/**
 * Quản lý tiện nghi (A4): nhóm và tiện nghi, tên tiếng Việt/tiếng Anh, icon, thứ tự hiển thị, ẩn/hiện.
 * Mỗi thao tác API trả lại toàn bộ danh sách, nên màn hình luôn khớp với thứ tự đã lưu.
 */
export function AmenityManager({ initial }: { initial: Groups }) {
  const t = useTranslations("AdminAmenities");
  const locale = useLocale();
  const [source, setSource] = useState(initial);
  const [groups, setGroups] = useState(initial);
  // Server gửi danh sách mới (tải lại trang): bắt đầu lại từ đó
  if (source !== initial) {
    setSource(initial);
    setGroups(initial);
  }
  const [busy, setBusy] = useState(false);
  // Chặn bấm chồng khi đang chờ API mà không tắt nút (tắt nút làm mất focus của bàn phím)
  const busyRef = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState("");
  const router = useRouter();

  // Làm mới cả dữ liệu server của trang, để quay lại trang (Back) không hiện danh sách cũ
  function saved(next: Groups) {
    setGroups(next);
    router.refresh();
  }

  /** `done`: câu đọc cho trình đọc màn hình khi xong (vd vị trí mới sau khi di chuyển) */
  async function run(request: () => Promise<Groups>, done?: string) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setStatus("");
    try {
      saved(await request());
      if (done) {
        setStatus(done);
      }
    } catch (caught) {
      setError(caught);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const put = (path: string, ids: string[]) => () => apiFetch<Groups>(path, { method: "PUT", json: { ids } });
  const patch = (path: string, json: object) => () => apiFetch<Groups>(path, { method: "PATCH", json });

  return (
    <div className="flex flex-col gap-6" aria-busy={busy || undefined}>
      <p role="status" className="sr-only">
        {status}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("hiddenHint")}</p>
        <GroupDialog onSaved={saved} />
      </div>
      <FormError error={error} />
      {groups.length === 0 && (
        <p className="rounded-xl border border-dashed px-6 py-12 text-center text-muted-foreground">
          {t("empty")}
        </p>
      )}
      {groups.map((group, groupIndex) => {
        const groupName = localized(group.name, locale);
        return (
          <section key={group.id} className="rounded-2xl border" aria-labelledby={`group-${group.id}`}>
            <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div className="flex min-w-0 flex-col">
                <h2 id={`group-${group.id}`} className="text-lg font-semibold">
                  {groupName}
                </h2>
                <p className="truncate text-sm text-muted-foreground">
                  <code>{group.key}</code>
                  {group.name.en && ` · ${group.name.en}`} ·{" "}
                  {t("amenityCount", { count: group.amenities.length })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <IconButton
                  label={t("moveUp", { name: groupName })}
                  disabled={groupIndex === 0}
                  onClick={() =>
                    run(
                      put(
                        "/admin/amenity-groups/order",
                        moved(
                          groups.map((g) => g.id),
                          groupIndex,
                          -1,
                        ),
                      ),
                      t("moved", { name: groupName, position: groupIndex }),
                    )
                  }
                >
                  <ArrowUpIcon />
                </IconButton>
                <IconButton
                  label={t("moveDown", { name: groupName })}
                  disabled={groupIndex === groups.length - 1}
                  onClick={() =>
                    run(
                      put(
                        "/admin/amenity-groups/order",
                        moved(
                          groups.map((g) => g.id),
                          groupIndex,
                          1,
                        ),
                      ),
                      t("moved", { name: groupName, position: groupIndex + 2 }),
                    )
                  }
                >
                  <ArrowDownIcon />
                </IconButton>
                <GroupDialog group={group} onSaved={saved} />
                <DeleteDialog
                  name={groupName}
                  description={t("deleteGroupDescription")}
                  blockedHint={group.amenities.length > 0 ? t("groupNotEmpty") : null}
                  endpoint={`/admin/amenity-groups/${group.id}`}
                  onDeleted={saved}
                />
                <AmenityDialog groups={groups} groupId={group.id} onSaved={saved} />
              </div>
            </header>
            {group.amenities.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">{t("emptyGroup")}</p>
            ) : (
              <ul className="divide-y">
                {group.amenities.map((amenity, index) => {
                  const name = localized(amenity.name, locale);
                  return (
                    <li key={amenity.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted",
                          !amenity.isActive && "opacity-50",
                        )}
                      >
                        {amenity.icon ? (
                          <AmenityIcon name={amenity.icon} className="size-5" />
                        ) : (
                          <MinusIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                        )}
                      </span>
                      {/* Rộng tối thiểu 10rem: màn hẹp thì hàng nút xuống dòng thay vì bóp tên */}
                      <div className="flex min-w-40 flex-1 flex-col">
                        <span className="flex flex-wrap items-center gap-2 font-medium">
                          {name}
                          {!amenity.isActive && <Badge variant="outline">{t("hidden")}</Badge>}
                        </span>
                        <span className="truncate text-sm text-muted-foreground">
                          <code>{amenity.key}</code>
                          {amenity.name.en && ` · ${amenity.name.en}`} ·{" "}
                          {t("listingCount", { count: amenity.listingCount })}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <IconButton
                          label={t("moveUp", { name })}
                          disabled={index === 0}
                          onClick={() =>
                            run(
                              put(
                                `/admin/amenity-groups/${group.id}/order`,
                                moved(
                                  group.amenities.map((a) => a.id),
                                  index,
                                  -1,
                                ),
                              ),
                              t("moved", { name, position: index }),
                            )
                          }
                        >
                          <ArrowUpIcon />
                        </IconButton>
                        <IconButton
                          label={t("moveDown", { name })}
                          disabled={index === group.amenities.length - 1}
                          onClick={() =>
                            run(
                              put(
                                `/admin/amenity-groups/${group.id}/order`,
                                moved(
                                  group.amenities.map((a) => a.id),
                                  index,
                                  1,
                                ),
                              ),
                              t("moved", { name, position: index + 2 }),
                            )
                          }
                        >
                          <ArrowDownIcon />
                        </IconButton>
                        <AmenityDialog groups={groups} amenity={amenity} onSaved={saved} />
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={amenity.isActive ? t("hideLabel", { name }) : t("showLabel", { name })}
                          onClick={() =>
                            run(patch(`/admin/amenities/${amenity.id}`, { isActive: !amenity.isActive }))
                          }
                        >
                          {amenity.isActive ? (
                            <EyeOffIcon data-icon="inline-start" aria-hidden="true" />
                          ) : (
                            <EyeIcon data-icon="inline-start" aria-hidden="true" />
                          )}
                          {amenity.isActive ? t("hide") : t("show")}
                        </Button>
                        <DeleteDialog
                          name={name}
                          description={t("deleteAmenityDescription")}
                          blockedHint={amenity.listingCount > 0 ? t("inUseHint") : null}
                          endpoint={`/admin/amenities/${amenity.id}`}
                          onDeleted={saved}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  // aria-disabled thay cho disabled: nút vừa đưa một mục lên đầu (hoặc xuống cuối) vẫn giữ focus
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      onClick={disabled ? undefined : onClick}
    >
      {children}
    </Button>
  );
}

/** Thêm nhóm (không truyền `group`) hoặc sửa tên nhóm */
function GroupDialog({ group, onSaved }: { group?: AdminAmenityGroup; onSaved: (groups: Groups) => void }) {
  const t = useTranslations("AdminAmenities");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [vi, setVi] = useState(group?.name.vi ?? "");
  const [en, setEn] = useState(group?.name.en ?? "");
  const create = useJsonForm(createAmenityGroupSchema, async (data) => {
    onSaved(await apiFetch<Groups>("/admin/amenity-groups", { method: "POST", json: data }));
  });
  const update = useJsonForm(updateAmenityGroupSchema, async (data) => {
    onSaved(await apiFetch<Groups>(`/admin/amenity-groups/${group!.id}`, { method: "PATCH", json: data }));
  });
  const form = group ? update : create;

  function onOpenChange(next: boolean) {
    if (form.pending) {
      return;
    }
    setOpen(next);
    if (next) {
      setKey("");
      setVi(group?.name.vi ?? "");
      setEn(group?.name.en ?? "");
      form.reset();
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const name = { vi, en };
    const saved = group ? await update.run({ name }) : await create.run({ key, name });
    if (saved) {
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {group ? (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("editLabel", { name: localized(group.name, locale) })}
            />
          }
        >
          <PencilIcon />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button />}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("addGroup")}
        </DialogTrigger>
      )}
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{group ? t("editGroup") : t("newGroup")}</DialogTitle>
          </DialogHeader>
          <FormError error={form.error} />
          {!group && (
            <TextField
              name="key"
              label={t("key")}
              description={t("keyHint")}
              value={key}
              onChange={(event) => setKey(event.target.value)}
              maxLength={50}
              autoComplete="off"
              error={form.fieldErrors.key}
            />
          )}
          <TextField
            name="nameVi"
            label={t("nameVi")}
            value={vi}
            onChange={(event) => setVi(event.target.value)}
            maxLength={AMENITY_NAME_MAX_LENGTH}
            error={form.fieldErrors["name.vi"]}
          />
          <TextField
            name="nameEn"
            label={t("nameEn")}
            value={en}
            onChange={(event) => setEn(event.target.value)}
            maxLength={AMENITY_NAME_MAX_LENGTH}
            error={form.fieldErrors["name.en"]}
          />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={form.pending} />}>
              {t("cancel")}
            </DialogClose>
            <SubmitButton pending={form.pending}>{t("save")}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Thêm tiện nghi vào nhóm `groupId`, hoặc sửa `amenity` (tên, icon, nhóm) */
function AmenityDialog({
  groups,
  groupId,
  amenity,
  onSaved,
}: {
  groups: Groups;
  groupId?: string;
  amenity?: AdminAmenity;
  onSaved: (groups: Groups) => void;
}) {
  const t = useTranslations("AdminAmenities");
  const locale = useLocale();
  const id = useId();
  const validation = useValidationMessage();
  const [open, setOpen] = useState(false);
  const initialGroup = amenity?.groupId ?? groupId ?? groups[0]?.id ?? "";
  const [key, setKey] = useState("");
  const [group, setGroup] = useState(initialGroup);
  const [vi, setVi] = useState(amenity?.name.vi ?? "");
  const [en, setEn] = useState(amenity?.name.en ?? "");
  const [icon, setIcon] = useState(amenity?.icon ?? "");
  const create = useJsonForm(createAmenitySchema, async (data) => {
    onSaved(await apiFetch<Groups>("/admin/amenities", { method: "POST", json: data }));
  });
  const update = useJsonForm(updateAmenitySchema, async (data) => {
    onSaved(await apiFetch<Groups>(`/admin/amenities/${amenity!.id}`, { method: "PATCH", json: data }));
  });
  const form = amenity ? update : create;
  const groupName = localized(groups.find((candidate) => candidate.id === initialGroup)?.name ?? {}, locale);
  const groupError = validation(form.fieldErrors.groupId);

  function onOpenChange(next: boolean) {
    if (form.pending) {
      return;
    }
    setOpen(next);
    if (next) {
      setKey("");
      setGroup(initialGroup);
      setVi(amenity?.name.vi ?? "");
      setEn(amenity?.name.en ?? "");
      setIcon(amenity?.icon ?? "");
      form.reset();
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const fields = { groupId: group, name: { vi, en }, icon };
    const saved = amenity ? await update.run(fields) : await create.run({ key, ...fields });
    if (saved) {
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {amenity ? (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("editLabel", { name: localized(amenity.name, locale) })}
            />
          }
        >
          <PencilIcon />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant="outline" size="sm" />}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("addAmenity")}
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{amenity ? t("editAmenity") : t("newAmenity", { group: groupName })}</DialogTitle>
          </DialogHeader>
          <FormError error={form.error} />
          {!amenity && (
            <TextField
              name="key"
              label={t("key")}
              description={t("keyHint")}
              value={key}
              onChange={(event) => setKey(event.target.value)}
              maxLength={50}
              autoComplete="off"
              error={form.fieldErrors.key}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="nameVi"
              label={t("nameVi")}
              value={vi}
              onChange={(event) => setVi(event.target.value)}
              maxLength={AMENITY_NAME_MAX_LENGTH}
              error={form.fieldErrors["name.vi"]}
            />
            <TextField
              name="nameEn"
              label={t("nameEn")}
              value={en}
              onChange={(event) => setEn(event.target.value)}
              maxLength={AMENITY_NAME_MAX_LENGTH}
              error={form.fieldErrors["name.en"]}
            />
          </div>
          {amenity && (
            <Field data-invalid={groupError ? true : undefined}>
              <FieldLabel htmlFor={`${id}-group`}>{t("group")}</FieldLabel>
              <select
                id={`${id}-group`}
                value={group}
                onChange={(event) => setGroup(event.target.value)}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
              >
                {groups.map((option) => (
                  <option key={option.id} value={option.id}>
                    {localized(option.name, locale)}
                  </option>
                ))}
              </select>
              {groupError && <FieldError>{groupError}</FieldError>}
            </Field>
          )}
          <IconPicker value={icon} onChange={setIcon} error={validation(form.fieldErrors.icon)} />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={form.pending} />}>
              {t("cancel")}
            </DialogClose>
            <SubmitButton pending={form.pending}>{t("save")}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Chọn icon lucide bằng cách tìm theo tên, có xem trước; chuỗi rỗng là không dùng icon */
function IconPicker({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const t = useTranslations("AdminAmenities");
  const id = useId();
  const [query, setQuery] = useState("");
  const { results, total } = useMemo(() => {
    const term = query.trim().toLowerCase().replace(/\s+/g, "-");
    if (!term) {
      const known = new Set<string>(iconNames);
      const suggested = SUGGESTED_ICONS.filter((name) => known.has(name));
      return { results: suggested, total: suggested.length };
    }
    // Khớp đúng tên, rồi tên bắt đầu bằng từ khóa, rồi khớp đầu một từ ("tent" trước "table-of-contents")
    const rank = (name: string) =>
      name === term ? 0 : name.startsWith(term) ? 1 : name.includes(`-${term}`) ? 2 : 3;
    const matches = iconNames
      .filter((name) => name.includes(term))
      .sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b));
    return { results: matches.slice(0, ICON_RESULTS), total: matches.length };
  }, [query]);

  return (
    <fieldset className="grid gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium">{t("icon")}</legend>
      <div className="flex items-center gap-3 text-sm">
        <span className="flex size-9 items-center justify-center rounded-lg border">
          {value ? (
            <AmenityIcon name={value} className="size-5" />
          ) : (
            <MinusIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
        </span>
        <span className="text-muted-foreground">
          {value ? t("iconSelected", { name: value }) : t("iconNone")}
        </span>
        {value && (
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onChange("")}>
            {t("iconNone")}
          </Button>
        )}
      </div>
      <Input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("iconSearch")}
        aria-label={t("iconSearch")}
        aria-controls={`${id}-results`}
      />
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {query.trim()
          ? total > results.length
            ? t("iconResultsLimited", { shown: results.length, total })
            : t("iconResults", { count: total })
          : null}
      </p>
      <div id={`${id}-results`} className="grid max-h-48 grid-cols-6 gap-1 overflow-y-auto sm:grid-cols-8">
        {results.map((name) => (
          <Button
            key={name}
            type="button"
            variant={name === value ? "default" : "ghost"}
            size="icon"
            aria-label={name}
            aria-pressed={name === value}
            title={name}
            onClick={() => onChange(name)}
          >
            <AmenityIcon name={name} className="size-5" />
          </Button>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Xóa hẳn (chỉ khi không bị chặn: tiện nghi chưa ai dùng, nhóm đã trống) */
function DeleteDialog({
  name,
  description,
  blockedHint,
  endpoint,
  onDeleted,
}: {
  name: string;
  description: string;
  /** Lý do không xóa được; có thì hộp thoại chỉ giải thích lý do, không có nút xóa */
  blockedHint: string | null;
  endpoint: string;
  onDeleted: (groups: Groups) => void;
}) {
  const t = useTranslations("AdminAmenities");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      onDeleted(await apiFetch<Groups>(endpoint, { method: "DELETE" }));
      setOpen(false);
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("deleteLabel", { name })}
            className={cn(blockedHint && "text-muted-foreground")}
          />
        }
      >
        <Trash2Icon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {blockedHint ? t("deleteBlockedTitle", { name }) : t("deleteTitle", { name })}
          </AlertDialogTitle>
          <AlertDialogDescription>{blockedHint ?? description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError error={error} />
        <AlertDialogFooter>
          {blockedHint ? (
            <AlertDialogCancel>{t("close")}</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={remove} disabled={pending}>
                {pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
                {t("delete")}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
