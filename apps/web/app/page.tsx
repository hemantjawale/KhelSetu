"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  BadgeCheck,
  RefreshCw,
  MapPin,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Trophy,
  Footprints,
  Ticket,
  LogOut,
  X,
  Menu,
  MessageSquareText,
  BookUser,
  Activity,
  ChevronDown,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  status,
  latest,
  type Dashboard,
  type Profile,
  type Job,
  type Action,
} from "../lib/domain";
import { Replay } from "./replay";
const date = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const initials = (name: string) =>
  name
    .split(" ")
    .map((v) => v[0])
    .join("")
    .slice(0, 2);
function Logo() {
  return (
    <div className="brand">
      <span>
        <Activity size={23} strokeWidth={3} />
      </span>
      KhelSetu
    </div>
  );
}
async function api(token: string, body?: unknown) {
  const res = await fetch("/api", {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok && data.error) throw Error(data.error);
  return data;
}
function Popup({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="spread mb-5">
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function Home() {
  const [data, set] = useState<Dashboard>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [token, auth] = useState("");
  const [profiles, options] = useState<Profile[]>([]),
    [tab, select] = useState("Overview"),
    [menu, toggle] = useState(false);
  const [selected, choose] = useState<Job>(),
    [form, compose] = useState(false),
    [coach, pick] = useState(""),
    [time, seek] = useState(0);
  const [range, period] = useState("All attempts"),
    [filter, filterBy] = useState("All"),
    [lang, language] = useState("");
  function close() {
    compose(false);
    choose(undefined);
    fail("");
    seek(0);
  }
  function go(t: string) {
    close();
    select(t);
    toggle(false);
    filterBy("All");
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please retry");
    } finally {
      wait(false);
    }
  }
  async function load(t: string, first = false) {
    let d = await api(t);
    if (!d.profile) {
      options(d.people || []);
      if (first && d.demo) {
        t = "asha";
        d = await api(t);
      } else return;
    }
    if (d.demo)
      options([
        ...(d.profile.role === "athlete"
          ? [d.profile]
          : [
              {
                id: "asha",
                name: "Asha Patil",
                role: "athlete",
                location: "",
                languages: "",
                fee: 0,
              },
            ]),
        ...d.coaches,
      ]);
    set(d);
    auth(t);
    sessionStorage.setItem("session", t);
  }
  useEffect(() => {
    const t = sessionStorage.getItem("session") || "";
    void run(async () => {
      try {
        await load(t, true);
      } catch (e) {
        sessionStorage.removeItem("session");
        if (t) await load("");
        throw e;
      }
    });
  }, []);
  function signout() {
    set(undefined);
    auth("");
    sessionStorage.removeItem("session");
    go("Overview");
  }
  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.currentTarget));
    void run(
      async () =>
        await load((await api("", { ...payload, type: "login" })).token),
    );
  }
  function send(input: Action) {
    void run(async () => {
      const result = await api(token, input);
      if (!result.profile) throw Error("Please sign in");
      set(result);
      go("Reviews");
    });
  }
  if (!data)
    return (
      <main className="login">
        <div className="panel">
          <Logo />
          <h1 className="my-5">
            {busy ? "Opening your workspace…" : "Welcome to KhelSetu"}
          </h1>
          {error && <p role="alert">{error}</p>}
          {!busy &&
            (profiles.length ? (
              profiles.map((p) => (
                <button
                  className="secondary w-full mt-3"
                  key={p.id}
                  onClick={() => run(() => load(p.id))}
                >
                  {p.name} · {p.role}
                </button>
              ))
            ) : (
              <form onSubmit={login}>
                <label>
                  Email
                  <input type="email" name="email" required />
                </label>
                <label>
                  Password
                  <input name="password" type="password" required />
                </label>
                <button className="primary">Sign in</button>
              </form>
            ))}
        </div>
      </main>
    );
  const { profile, jobs, credits, coaches } = data,
    isCoach = profile.role === "coach";
  const attempts = jobs
    .flatMap((j) => j.attempts.map((a) => ({ ...a, job: j })))
    .sort((a, b) => a.created.localeCompare(b.created));
  const visible = range === "Last 5" ? attempts.slice(-5) : attempts;
  const best = Math.max(0, ...attempts.map((a) => a.distance));
  const pending = jobs.filter((j) => status(j) === "In review");
  const note = attempts
    .filter((a) => a.review)
    .sort((a, b) => b.review!.created.localeCompare(a.review!.created))[0];
  const name = (id: string) =>
    coaches.find((p) => p.id === id)?.name || "Coach";
  function open(j: Job) {
    choose(j);
    seek(latest(j).review?.time ?? 0);
  }
  function start(id: string) {
    pick(id);
    compose(true);
  }
  const links = isCoach
    ? ["Overview", "Reviews"]
    : ["Overview", "Reviews", "Find coaches", "My passport"];
  const icons = [LayoutDashboard, ClipboardList, Users, BookUser];
  const list = (items: Job[]) => (
    <div>
      {!items.length && <p className="py-6">No reviews here yet.</p>}
      {items.map((j) => (
        <button key={j.id} className="job" onClick={() => open(j)}>
          <span className="avatar">
            {initials(isCoach ? j.name : name(j.coach))}
          </span>
          <span className="grow">
            <b>{isCoach ? j.name : name(j.coach)}</b>
            <small>
              {date(latest(j).created)} · {latest(j).distance} cm
            </small>
          </span>
          <span className={"tag " + (status(j) === "In review" ? "amber" : "")}>
            {status(j)}
          </span>
          <ArrowUpRight size={17} />
        </button>
      ))}
    </div>
  );
  const recent = (
    <section className="panel">
      <div className="spread">
        <h2>{isCoach ? "Review queue" : "Recent reviews"}</h2>
        <button className="link" onClick={() => go("Reviews")}>
          View all <ArrowRight size={16} />
        </button>
      </div>
      {list((isCoach ? pending : jobs).slice(0, 4))}
    </section>
  );
  const chart = (
    <section className="panel">
      <div className="spread">
        <h2>Jump progress</h2>
        <select
          aria-label="Chart range"
          value={range}
          onChange={(e) => period(e.target.value)}
        >
          <option>All attempts</option>
          <option>Last 5</option>
        </select>
      </div>
      <p className="mb-6">Standing broad jump · cm</p>
      {visible.length ? (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={visible.map((a) => ({
                day: date(a.created),
                Distance: a.distance,
              }))}
              margin={{ top: 9, right: 16, bottom: 4, left: -25 }}
            >
              <defs>
                <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#149071" stopOpacity=".23" />
                  <stop offset="100%" stopColor="#149071" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#dce6e3"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="day"
                tickMargin={10}
                tickLine={false}
                axisLine={false}
                fontSize={11}
                minTickGap={15}
              />
              <YAxis
                domain={["dataMin - 5", "dataMax + 5"]}
                tickLine={false}
                axisLine={false}
                fontSize={11}
              />
              <Tooltip />
              <Area
                type="linear"
                dataKey="Distance"
                stroke="#008264"
                strokeWidth={3}
                fill="url(#fill)"
                dot={{ r: 4, fill: "white", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p>Log your first jump to get started.</p>
      )}
    </section>
  );
  const stats = isCoach
    ? [
        [ClipboardList, pending.length, "Awaiting review"],
        [Users, new Set(jobs.map((j) => j.athlete)).size, "Athletes"],
        [
          BadgeCheck,
          jobs.filter((j) => status(j) === "Complete").length,
          "Completed jobs",
        ],
      ]
    : [
        [Trophy, best ? best + " cm" : "—", "Personal best"],
        [Footprints, attempts.length, "Jumps logged"],
        [Ticket, credits, "Coaching credits"],
      ];
  const notice = error && <p role="alert">{error}</p>;
  return (
    <div className="shell">
      <aside className={menu ? "expanded" : ""}>
        <Logo />
        <nav>
          {links.map((s, i) => {
            const Icon = icons[i];
            return (
              <button
                className={tab === s ? "on" : ""}
                key={s}
                onClick={() => go(s)}
              >
                <Icon size={19} />
                {s}
              </button>
            );
          })}
        </nav>
        <div className="sideEnd">
          <p>
            One Nation.
            <br />
            One Athlete.
          </p>
          <button onClick={signout}>
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <div className="workspace">
        <header>
          <button
            className="hamburger"
            aria-label="Open menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <b>{tab}</b>
          <div className="grow" />
          <button
            aria-label="Refresh"
            disabled={busy}
            onClick={() => run(() => load(token))}
          >
            <RefreshCw size={17} className={busy ? "animate-spin" : ""} />
          </button>
          {data.demo && <span className="demo">Demo</span>}
          <div className="account">
            <span className="avatar">{initials(profile.name)}</span>
            <div>
              <b>{profile.name}</b>
              <small className="capitalize">{profile.role}</small>
            </div>
            {data.demo && (
              <>
                <ChevronDown size={15} />
                <select
                  aria-label="Demo profile"
                  disabled={busy}
                  value={token}
                  onChange={(e) => {
                    const id = e.target.value;
                    go("Overview");
                    void run(() => load(id));
                  }}
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.role}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </header>
        <main className="content">
          {!selected && !form && notice}
          {tab === "Overview" && (
            <>
              <section className="hero">
                <div>
                  <small>ATHLETICS &nbsp; / &nbsp; STANDING BROAD JUMP</small>
                  <h1>Welcome back, {profile.name.split(" ")[0]}!</h1>
                  <p>
                    {isCoach
                      ? pending.length + " jumps waiting for your feedback."
                      : attempts.length
                        ? "Your latest jump measured " +
                          attempts.at(-1)!.distance +
                          " cm."
                        : "Record a jump and get feedback from a coach."}
                  </p>
                  <button
                    className="primary"
                    onClick={() =>
                      isCoach ? go("Reviews") : start(coaches[0]?.id || "")
                    }
                  >
                    {isCoach ? (
                      <>
                        <ClipboardList size={18} />
                        Open reviews
                      </>
                    ) : (
                      <>
                        <Plus size={18} />
                        Log a jump
                      </>
                    )}
                  </button>
                </div>
              </section>
              <div className="stats">
                {stats.map(([Icon, value, title]) => {
                  const Symbol = Icon as typeof Trophy;
                  return (
                    <div className="panel" key={String(title)}>
                      <span>
                        <Symbol size={23} />
                      </span>
                      <div>
                        <p>{String(title)}</p>
                        <strong>{String(value)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
              {isCoach ? (
                recent
              ) : (
                <>
                  <div className="cols">
                    {chart}
                    <section className="panel note">
                      <div className="spread">
                        <h2>Coach feedback</h2>
                        <MessageSquareText size={20} />
                      </div>
                      {note ? (
                        <>
                          <div className="flex gap-3 items-center my-5">
                            <span className="avatar">
                              {initials(name(note.job.coach))}
                            </span>
                            <div>
                              <b>{name(note.job.coach)}</b>
                              <small>
                                {date(note.review!.created)} · {note.distance}{" "}
                                cm
                              </small>
                            </div>
                          </div>
                          <blockquote>{note.review!.note}</blockquote>
                          <button
                            className="link"
                            onClick={() => open(note.job)}
                          >
                            Open review <ArrowRight size={16} />
                          </button>
                        </>
                      ) : (
                        <p>
                          Feedback will appear here after your first review.
                        </p>
                      )}
                    </section>
                  </div>
                  {recent}
                </>
              )}
            </>
          )}
          {tab === "Reviews" && (
            <section className="panel">
              <div className="spread">
                <h2>Standing broad jump</h2>
                <select
                  aria-label="Review status"
                  value={filter}
                  onChange={(e) => filterBy(e.target.value)}
                >
                  {["All", "In review", "Follow-up", "Retake", "Complete"].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
              </div>
              {list(
                jobs.filter((j) => filter === "All" || status(j) === filter),
              )}
            </section>
          )}
          {tab === "Find coaches" && (
            <>
              <h1>Find a coach</h1>
              <p>
                One credit covers an initial review and a follow-up. Fees are
                indicative.
              </p>
              <input
                placeholder="Filter by name, city or language"
                aria-label="Find a coach"
                value={lang}
                onChange={(e) => language(e.target.value)}
              />
              {coaches
                .filter((c) =>
                  [c.languages, c.location, c.name]
                    .join(" ")
                    .toLowerCase()
                    .includes(lang.toLowerCase()),
                )
                .map((c) => (
                  <section key={c.id} className="panel spread">
                    <div>
                      <h2>{c.name}</h2>
                      <p>
                        {c.location} · {c.languages}
                      </p>
                      <small>Standing broad jump · ₹{c.fee} per pair</small>
                    </div>
                    <button className="primary" onClick={() => start(c.id)}>
                      Request review
                    </button>
                  </section>
                ))}
              {!coaches.some((c) =>
                [c.languages, c.location, c.name]
                  .join(" ")
                  .toLowerCase()
                  .includes(lang.toLowerCase()),
              ) && <p>No matching coaches.</p>}
            </>
          )}
          {tab === "My passport" && (
            <>
              <section className="panel spread">
                <div>
                  <h1>{profile.name}</h1>
                  <p className="flex items-center gap-1">
                    <MapPin size={15} />
                    {profile.location} · {profile.languages}
                  </p>
                </div>
                <button className="secondary" onClick={() => window.print()}>
                  Print passport
                </button>
              </section>
              {chart}
              <section className="panel">
                <h2>Attempt history</h2>
                <p>
                  {data.demo ? "Demo · " : ""}Self-reported tape measurements
                </p>
                {attempts
                  .slice()
                  .reverse()
                  .map((a) => (
                    <div className="job" key={a.id}>
                      {date(a.created)}
                      <b>{a.distance} cm</b>
                      <span className="grow">{name(a.job.coach)}</span>
                      {a.review ? "Reviewed" : "Pending"}
                    </div>
                  ))}
              </section>
            </>
          )}
        </main>
      </div>
      {selected && !form && (
        <Popup
          title={isCoach ? selected.name : name(selected.coach)}
          close={close}
        >
          {selected.attempts.map((a) => (
            <div className="mb-4" key={a.id}>
              <div className="spread mb-2">
                <b>
                  {a.distance} cm · {date(a.created)}
                </b>
                <small>Self-reported</small>
              </div>
              {a === latest(selected) ? (
                <Replay attempt={a} time={time} setTime={seek} />
              ) : (
                <Previous attempt={a} />
              )}
              {a.review && (
                <blockquote>
                  {a.review.retry ? "Retake requested · " : ""}
                  {a.review.note}
                </blockquote>
              )}
            </div>
          ))}
          {notice}
          {isCoach && status(selected) === "In review" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                send({
                  type: "review",
                  athlete: selected.athlete,
                  id: latest(selected).id,
                  job: selected.id,
                  time,
                  note: String(f.get("note")),
                  retry: f.has("retry"),
                });
              }}
            >
              <label>
                Feedback at {(time / 1000).toFixed(2)} s
                <textarea
                  name="note"
                  required
                  minLength={3}
                  maxLength={1200}
                  placeholder="One observation and one practice task"
                />
              </label>
              <label className="check">
                <input type="checkbox" name="retry" />
                Request a clearer recording
              </label>
              <button className="primary" disabled={busy}>
                Send feedback
              </button>
            </form>
          )}
          {!isCoach && ["Follow-up", "Retake"].includes(status(selected)) && (
            <button className="primary" onClick={() => start(selected.coach)}>
              Log {status(selected).toLowerCase()}
            </button>
          )}
        </Popup>
      )}
      {form && (
        <Popup title={selected ? "Add to review" : "Log a jump"} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                file = f.get("file") as File;
              if (file.size > 65535) {
                fail("Choose a motion packet under 64 KB");
                return;
              }
              const packet = file.size
                ? btoa(
                    Array.from(new Uint8Array(await file.arrayBuffer()), (b) =>
                      String.fromCharCode(b),
                    ).join(""),
                  )
                : undefined;
              send({
                type: "submit",
                id: crypto.randomUUID(),
                coach,
                job: selected?.id,
                distance: Number(f.get("distance")),
                packet,
                consent: true,
              });
            }}
          >
            <p>
              Standing broad jump ·{" "}
              {selected
                ? "Included in this review"
                : "1 credit for two reviews · " + credits + " left"}
            </p>
            <label>
              Coach
              <select
                required
                disabled={!!selected}
                value={coach}
                onChange={(e) => pick(e.target.value)}
              >
                {coaches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.location}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Measured distance (cm)
              <input
                required
                name="distance"
                type="number"
                min="1"
                max="500"
                placeholder="e.g. 168"
              />
            </label>
            <label>
              Motion packet (optional)
              <input name="file" type="file" accept=".bin" />
            </label>
            <label className="check">
              <input type="checkbox" required />
              Share this attempt with the selected coach.
            </label>
            {notice}
            <button
              disabled={busy || !coach || (!selected && !credits)}
              className="primary"
            >
              Submit for review
            </button>
          </form>
        </Popup>
      )}
    </div>
  );
}
function Previous({ attempt }: { attempt: Job["attempts"][number] }) {
  const [t, seek] = useState(attempt.review?.time || 0);
  return (
    <details>
      <summary>Earlier attempt</summary>
      <Replay attempt={attempt} time={t} setTime={seek} />
    </details>
  );
}
