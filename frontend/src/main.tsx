import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, CircleAlert, Clock3, FolderKanban, LayoutGrid, ListChecks, LogOut, Plus, Trash2, Users } from 'lucide-react'
import { allPages, api, configured, demo, observeToken, signIn, signOut, signUp } from './client'
import './style.css'

type Profile = { userId: string; fullName: string; emailNormalized: string }
type Project = { projectId: string; name: string; description: string; ownerId: string }
type Status = 'TODO' | 'IN_PROGRESS' | 'DONE'
type Task = { taskId: string; projectId: string; title: string; description: string; status: Status; priority: string; dueAt?: string; assigneeId?: string }
type Member = { userId: string; role: 'OWNER' | 'MEMBER'; profile?: Profile }
type Summary = { projectCount: number; assignedCount: number; doneCount: number; assigned: Task[]; overdue: Task[]; dueSoon: Task[] }
type Detail = { project: Project; tasks: Task[]; members: Member[]; progress: { completionPercent: number; doneTasks: number; totalTasks: number } }
type Dialog = { kind: 'project' | 'edit-project' | 'member' | 'task' | 'edit-task'; task?: Task }

const labels: Record<Status, string> = { TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', DONE: 'Hoàn thành' }
const next: Record<Status, Status[]> = { TODO: ['IN_PROGRESS'], IN_PROGRESS: ['DONE', 'TODO'], DONE: ['IN_PROGRESS'] }
const formatDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Đã xảy ra lỗi.'
const dateField = (date?: string) => date ? new Date(Date.parse(date) + 7 * 3600_000).toISOString().slice(0, 16) : ''

function App() {
  const [token, setToken] = useState('')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem('studyflow_saved_email') ?? '' } catch { return '' }
  })
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [rememberMe, setRememberMe] = useState(() => {
    try { return localStorage.getItem('studyflow_remember') !== 'false' } catch { return true }
  })
  const [recentAccounts, setRecentAccounts] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('studyflow_recent_accounts') || '[]') } catch { return [] }
  })
  const [isRegistering, setIsRegistering] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => {
    const unsubscribe = observeToken(value => { setToken(value); setReady(true) }, err => { setError(errorText(err)); setReady(true) })
    return unsubscribe
  }, [])

  if (!ready) return <main className="login"><p>Đang kiểm tra phiên đăng nhập…</p></main>
  if (token) return <Workspace token={token} logout={() => { setToken(''); void signOut() }} />
  return <main className="login"><section className="login-card">
    <Brand /><h1>Quản lý công việc nhóm.</h1>
    <p>Tạo dự án, phân công nhiệm vụ và theo dõi tiến độ học tập trên StudyFlow.</p>
    {error && <p className="error" role="alert">{error}</p>}
    {demo ? <>
      <h2>Chọn tài khoản demo</h2>
      {[['a', 'Nguyễn Minh An', 'Trưởng nhóm'], ['b', 'Trần Gia Bình', 'Thành viên'], ['c', 'Lê Minh Chi', 'Người ngoài dự án']].map(([id, name, role]) =>
        <button className="account" key={id} onClick={() => { sessionStorage.setItem('studyflow-demo', 'demo-' + id); setToken('demo-' + id) }}>
          <span><strong>{name}</strong><small>{role}</small></span><ArrowRight size={17} />
        </button>)}
    </> : <form onSubmit={async e => {
      e.preventDefault()
      setError('')
      setSubmitting(true)
      try {
        if (isRegistering) {
          await signUp(email, password, fullName)
        } else {
          await signIn(email, password)
        }
        try {
          if (rememberMe) {
            localStorage.setItem('studyflow_saved_email', email)
            localStorage.setItem('studyflow_remember', 'true')
            const updated = [email, ...recentAccounts.filter(e => e.toLowerCase() !== email.toLowerCase())].slice(0, 4)
            localStorage.setItem('studyflow_recent_accounts', JSON.stringify(updated))
            setRecentAccounts(updated)
          } else {
            localStorage.removeItem('studyflow_saved_email')
            localStorage.setItem('studyflow_remember', 'false')
          }
        } catch {}
      } catch (err) {
        setError(errorText(err))
      } finally {
        setSubmitting(false)
      }
    }}>
      {isRegistering && (
        <label>Họ và tên<input type="text" required autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Ví dụ: Nguyễn Văn A" /></label>
      )}
      <label>Email<input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
      {!isRegistering && recentAccounts.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '-4px', marginBottom: '4px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: '#6b7280' }}>Đã lưu:</span>
          {recentAccounts.map(acc => (
            <button
              key={acc}
              type="button"
              onClick={() => setEmail(acc)}
              style={{
                fontSize: '12px',
                padding: '2px 8px',
                borderRadius: '12px',
                background: acc === email ? '#dcfce7' : '#f3f4f6',
                border: acc === email ? '1px solid #86efac' : '1px solid #e5e7eb',
                color: acc === email ? '#166534' : '#374151',
                cursor: 'pointer'
              }}
            >
              {acc}
            </button>
          ))}
        </div>
      )}
      <label>Mật khẩu<input type="password" required autoComplete={isRegistering ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '8px', fontWeight: 'normal', fontSize: '14px', cursor: 'pointer', margin: '2px 0 6px', color: '#374151' }}>
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={e => setRememberMe(e.target.checked)}
          style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--green)' }}
        />
        Ghi nhớ tài khoản trên thiết bị này
      </label>
      <button className="primary" disabled={!configured || submitting} type="submit">
        {submitting ? 'Đang xử lý…' : (isRegistering ? 'Đăng ký tài khoản' : 'Đăng nhập')}
      </button>
      <div style={{ textAlign: 'center', marginTop: '14px' }}>
        <button type="button" style={{ background: 'none', border: 'none', color: '#16a34a', cursor: 'pointer', fontSize: '14px', textDecoration: 'underline' }} onClick={() => { setIsRegistering(!isRegistering); setError('') }}>
          {isRegistering ? 'Đã có tài khoản? Đăng nhập ngay' : 'Chưa có tài khoản? Đăng ký tài khoản mới'}
        </button>
      </div>
    </form>}
    {!demo && !configured && <p>Thiếu cấu hình Google Cloud/Firebase. Xem hướng dẫn trong mã nguồn.</p>}
  </section></main>
}

function Brand() {
  return <div className="brand"><span><BookOpen size={21} /></span>StudyFlow</div>
}

function Workspace({ token, logout }: { token: string; logout: () => void }) {
  const read = useMemo(() => api(token), [token])
  const [profile, setProfile] = useState<Profile>()
  const [projects, setProjects] = useState<Project[]>([])
  const [summary, setSummary] = useState<Summary>()
  const [view, setView] = useState('home')
  const [detail, setDetail] = useState<Detail>()
  const [dialog, setDialog] = useState<Dialog>()
  const [version, reload] = useState(0)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(true)
  const path = '/projects/' + view

  useEffect(() => {
    let active = true
    Promise.all([read<Profile>('/me'), allPages<Project>(read, '/projects'), read<Summary>('/dashboard/summary')])
      .then(([me, list, totals]) => { if (active) { setProfile(me); setProjects(list); setSummary(totals) } })
      .catch(err => { if (active) setError(errorText(err)) })
      .finally(() => { if (active) setPending(false) })
    return () => { active = false }
  }, [read, version])

  useEffect(() => {
    let active = true
    if (view !== 'home' && view !== 'projects') {
      Promise.all([read<Project>(path), allPages<Task>(read, path + '/tasks'),
        allPages<Member>(read, path + '/members'), read<Detail['progress']>(path + '/progress')])
        .then(([project, tasks, members, progress]) => { if (active) setDetail({ project, tasks, members, progress }) })
        .catch(err => { if (active) setError(errorText(err)) })
    }
    return () => { active = false }
  }, [view, path, version, read])

  function navigate(id: string) {
    setError(''); setDetail(undefined); setView(id)
  }

  function open(value: Dialog) { setFormError(''); setDialog(value) }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || busy) return
    setBusy(true); setFormError('')
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    try {
      if (dialog.kind === 'project') {
        const project = await read<Project>('/projects', 'POST', data)
        navigate(project.projectId)
      } else if (dialog.kind === 'edit-project') {
        await read(path, 'PATCH', data)
      } else if (dialog.kind === 'member') {
        await read(path + '/members', 'POST', data)
      } else {
        const taskPath = path + '/tasks' + (dialog.task ? '/' + dialog.task.taskId : '')
        await read(taskPath, dialog.task ? 'PATCH' : 'POST', {
          ...data, assigneeId: data.assigneeId || null,
          dueAt: data.dueAt ? new Date(data.dueAt + ':00+07:00').toISOString() : null,
        })
      }
      setDialog(undefined); reload(n => n + 1)
    } catch (err) { setFormError(errorText(err)) }
    finally { setBusy(false) }
  }

  async function change(task: Task, status: Status) {
    if (busy) return
    setBusy(true); setError('')
    try {
      await read('/projects/' + task.projectId + '/tasks/' + task.taskId + '/status', 'PATCH', { status })
      reload(n => n + 1)
    } catch (err) { setError(errorText(err)) }
    finally { setBusy(false) }
  }

  async function removeProject() {
    if (!detail || !owner || busy) return
    const confirmed = window.confirm(`Bạn có chắc chắn muốn kết thúc và xóa vĩnh viễn dự án "${detail.project.name}" không?\n\nToàn bộ nhiệm vụ và dữ liệu phân công liên quan sẽ bị xóa khỏi hệ thống.`)
    if (!confirmed) return
    setBusy(true); setError('')
    try {
      await read(path, 'DELETE')
      navigate('projects')
      reload(n => n + 1)
    } catch (err) { setError(errorText(err)) }
    finally { setBusy(false) }
  }

  const owner = Boolean(detail && profile?.userId === detail.project.ownerId)
  const activeProject = detail?.project
  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Điều hướng">
        <button className={view === 'home' ? 'active' : ''} onClick={() => navigate('home')}><LayoutGrid size={18} />Tổng quan</button>
        <button className={view !== 'home' ? 'active' : ''} onClick={() => navigate('projects')}><FolderKanban size={18} />Dự án</button>
      </nav>
      <button className="logout" onClick={logout}><LogOut size={18} />Đăng xuất</button>
    </aside>
    <main className="workspace">
      <header className="top"><span>{view === 'home' ? 'Tổng quan' : 'Dự án'}</span><div className="identity">
        {demo && <span className="demo-label">Demo cục bộ</span>}
        {profile && <><span className="avatar">{profile.fullName.split(' ').at(-1)?.[0]}</span><strong>{profile.fullName}</strong></>}
      </div></header>
      <div className="content">
        {error && <p className="error" role="alert">{error} <button onClick={() => { setError(''); reload(n => n + 1) }}>Tải lại</button></p>}
        {pending && <p role="status">Đang tải dữ liệu…</p>}
        {!pending && (view === 'home' || view === 'projects') && <>
          <div className="heading"><div>
            <h1>{view === 'home' ? 'Tổng quan công việc' : 'Dự án của tôi'}</h1>
            <p>{view === 'home' ? 'Theo dõi nhiệm vụ được giao và các mốc thời hạn.' : 'Quản lý các dự án học tập bạn đang tham gia.'}</p>
          </div><button className="primary" disabled={!profile} onClick={() => open({ kind: 'project' })}><Plus size={17} />Tạo dự án</button></div>
          {view === 'home' && summary && <div className="metrics">
            <Metric icon={<FolderKanban />} label="Dự án tham gia" value={summary.projectCount} />
            <Metric icon={<ListChecks />} label="Được giao" value={summary.assignedCount} />
            <Metric icon={<CheckCircle2 />} label="Hoàn thành" value={summary.doneCount} />
            <Metric icon={<CircleAlert />} label="Quá hạn" value={summary.overdue.length} />
          </div>}
          <section className="panel"><h2>Dự án của tôi</h2>
            {projects.length ? projects.map(project => <button className="project-link" key={project.projectId} onClick={() => navigate(project.projectId)}>
              <span className="project-icon"><FolderKanban size={21} /></span><span><strong>{project.name}</strong><small>{project.description || 'Chưa có mô tả'}</small></span><ArrowRight size={18} />
            </button>) : <p className="empty">Bạn chưa tham gia dự án nào.</p>}
          </section>
          {view === 'home' && summary && <div className="twocol">
            <Deadline title="Sắp đến hạn" tasks={summary.dueSoon} navigate={navigate}/>
            <Deadline title="Quá hạn" tasks={summary.overdue} navigate={navigate}/>
            <Deadline title="Nhiệm vụ được giao" tasks={summary.assigned} navigate={navigate}/>
          </div>}
        </>}
        {view !== 'home' && view !== 'projects' && !detail && !error && <p role="status">Đang tải dự án…</p>}
        {detail && <>
          <button className="back" onClick={() => navigate('projects')}><ArrowLeft size={16}/> Tất cả dự án</button>
          <div className="heading"><div><h1>{detail.project.name}</h1><p>{detail.project.description || 'Chưa có mô tả'}</p></div>
            {owner && <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button onClick={() => open({ kind: 'edit-project' })}>Sửa dự án</button>
              <button
                type="button"
                onClick={removeProject}
                disabled={busy}
                style={{
                  background: '#fef2f2',
                  color: '#b91c1c',
                  border: '1px solid #fecaca',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={16} /> Kết thúc dự án
              </button>
            </div>}
          </div>
          <section className="panel progress-panel"><h2>Tiến độ dự án</h2><strong>{detail.progress.completionPercent}%</strong>
            <progress max="100" value={detail.progress.completionPercent} aria-label="Tiến độ dự án"/>
            <p>{detail.progress.doneTasks}/{detail.progress.totalTasks} nhiệm vụ hoàn thành</p>
          </section>
          <section className="panel"><div className="section-head"><h2>Nhiệm vụ</h2>
            {owner && <button className="primary" onClick={() => open({ kind: 'task' })}><Plus size={16}/>Tạo nhiệm vụ</button>}
          </div>
          {!detail.tasks.length && <p className="empty">Dự án chưa có nhiệm vụ.</p>}
          {detail.tasks.map(task => <article className="task" key={task.taskId}>
            <div><h3>{task.title}</h3><p>{task.description}</p><small>{detail.members.find(m => m.userId === task.assigneeId)?.profile?.fullName ?? 'Chưa phân công'} · {task.dueAt ? formatDate.format(new Date(task.dueAt)) : 'Chưa đặt hạn'} · {({ LOW: 'Thấp', MEDIUM: 'Vừa', HIGH: 'Cao' })[task.priority]}</small></div>
            <div className="task-actions"><span className={'badge ' + task.status}>{labels[task.status]}</span>
              {(owner || task.assigneeId === profile?.userId) && <select aria-label={'Đổi trạng thái ' + task.title} disabled={busy} value="" onChange={e => void change(task, e.target.value as Status)}>
                <option value="" disabled>Đổi trạng thái</option>{next[task.status].map(status => <option key={status} value={status}>{labels[status]}</option>)}
              </select>}
              {owner && <button onClick={() => open({ kind: 'edit-task', task })}>Sửa</button>}
            </div>
          </article>)}
          </section>
          <section className="panel"><div className="section-head"><h2><Users size={19}/> Thành viên</h2>
            {owner && <button onClick={() => open({ kind: 'member' })}><Plus size={16}/>Thêm thành viên</button>}
          </div>
          {detail.members.map(member => <div className="member" key={member.userId}><strong>{member.profile?.fullName ?? member.userId}</strong><span>{member.role === 'OWNER' ? 'Trưởng nhóm' : 'Thành viên'}</span></div>)}
          </section>
        </>}
      </div>
    </main>
    {dialog && <dialog ref={node => { if (node && !node.open) node.showModal() }} aria-labelledby="form-title" onCancel={e => { e.preventDefault(); if (!busy) setDialog(undefined) }}><form onSubmit={submit}>
      <h2 id="form-title">{{ project: 'Tạo dự án', 'edit-project': 'Sửa dự án', member: 'Thêm thành viên', task: 'Tạo nhiệm vụ', 'edit-task': 'Sửa nhiệm vụ' }[dialog.kind]}</h2>
      {(dialog.kind === 'project' || dialog.kind === 'edit-project') && <>
        <label>Tên dự án<input name="name" autoFocus required maxLength={120} defaultValue={dialog.kind === 'edit-project' ? activeProject?.name : ''}/></label>
        <label>Mô tả<textarea name="description" maxLength={2000} defaultValue={dialog.kind === 'edit-project' ? activeProject?.description : ''}/></label>
      </>}
      {dialog.kind === 'member' && <label>Email tài khoản<input name="email" type="email" autoFocus required maxLength={254}/></label>}
      {(dialog.kind === 'task' || dialog.kind === 'edit-task') && <>
        <label>Tên nhiệm vụ<input name="title" autoFocus required maxLength={160} defaultValue={dialog.task?.title}/></label>
        <label>Mô tả<textarea name="description" maxLength={2000} defaultValue={dialog.task?.description}/></label>
        <label>Người phụ trách<select name="assigneeId" defaultValue={dialog.task?.assigneeId ?? ''}><option value="">Chưa phân công</option>
          {detail?.members.map(member => <option key={member.userId} value={member.userId}>{member.profile?.fullName ?? member.userId}</option>)}
        </select></label>
        <label>Thời hạn (giờ Việt Nam)<input type="datetime-local" name="dueAt" defaultValue={dateField(dialog.task?.dueAt)}/></label>
        <label>Ưu tiên<select name="priority" defaultValue={dialog.task?.priority ?? 'MEDIUM'}><option value="LOW">Thấp</option><option value="MEDIUM">Vừa</option><option value="HIGH">Cao</option></select></label>
      </>}
      {formError && <p className="error" role="alert">{formError}</p>}
      <div className="form-actions"><button type="button" disabled={busy} onClick={() => setDialog(undefined)}>Hủy</button><button type="submit" className="primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button></div>
    </form></dialog>}
  </div>
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <div className="metric"><span>{icon}</span><small>{label}</small><strong>{value}</strong></div>
}

function Deadline({ title, tasks, navigate }: { title: string; tasks: Task[]; navigate: (id: string) => void }) {
  return <section className="panel"><h2><Clock3 size={18}/> {title}</h2>
    {tasks.length ? tasks.map(task => <button className="deadline" key={task.projectId + task.taskId} onClick={() => navigate(task.projectId)}>
      <span><strong>{task.title}</strong><small>{task.dueAt ? formatDate.format(new Date(task.dueAt)) : 'Chưa đặt hạn'}</small></span><ArrowRight size={16}/>
    </button>) : <p className="empty">Không có nhiệm vụ.</p>}
  </section>
}

createRoot(document.getElementById('root')!).render(<App />)
