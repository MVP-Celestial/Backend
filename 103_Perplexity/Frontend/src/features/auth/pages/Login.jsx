import React, { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Lock, Mail } from 'lucide-react'
import { useAuth } from '../hook/useAuth'
import { AuthLayout, Field, FormAlert, SubmitButton, EMAIL_RE } from '../components/AuthUI'

function validate({ email, password }) {
  const e = {}
  if (!email.trim()) e.email = 'Enter your email'
  else if (!EMAIL_RE.test(email.trim())) e.email = 'That email doesn’t look right'
  if (!password) e.password = 'Enter your password'
  return e
}

const Login = () => {
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [warping, setWarping] = useState(false) // signed in: playing the black-hole exit

  const user = useSelector((s) => s.auth.user)
  const loading = useSelector((s) => s.auth.loading)
  const { handleLogin } = useAuth()
  const navigate = useNavigate()

  if (!loading && user && !submitting && !warping) return <Navigate to="/" replace />

  const update = (key) => (e) => {
    const next = { ...form, [key]: e.target.value }
    setForm(next)
    setServerError('')
    if (touched[key]) setErrors(validate(next))
  }
  // Errors appear only after a submit attempt; after that they update as you type.
  const blur = (key) => () => {
    if (touched[key]) setErrors(validate(form))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const found = validate(form)
    setErrors(found)
    setTouched({ email: true, password: true })
    if (Object.keys(found).length) return

    setSubmitting(true)
    const res = await handleLogin({ email: form.email.trim(), password: form.password })
    setSubmitting(false)

    if (res.ok) setWarping(true) // AuthLayout plays the warp, then calls onWarped
    else {
      setErrors(res.fieldErrors || {})
      setServerError(res.message || '')
    }
  }

  const needsVerify = /verify/i.test(serverError)

  return (
    <AuthLayout
      mode="login"
      warp={warping}
      onWarped={() => navigate('/', { replace: true, state: { fromWarp: true } })}
      eyebrow="Welcome back"
      title="Welcome back"
      subtitle="Sign in to pick up your threads where you left them."
    >
      <FormAlert tone={needsVerify ? 'info' : 'error'}>
        {serverError}
        {needsVerify && <span className="block mt-1 opacity-80">Check your inbox for the verification link, then sign in again.</span>}
      </FormAlert>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field
          label="Email"
          type="email"
          name="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          autoFocus
          placeholder="you@example.com"
          value={form.email}
          onChange={update('email')}
          onBlur={blur('email')}
          error={touched.email && errors.email}
        />
        <Field
          label="Password"
          type="password"
          name="password"
          icon={Lock}
          autoComplete="current-password"
          placeholder="Your password"
          value={form.password}
          onChange={update('password')}
          onBlur={blur('password')}
          error={touched.password && errors.password}
        />
        <div className="pt-2" />
        <SubmitButton loading={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</SubmitButton>
      </form>
    </AuthLayout>
  )
}

export default Login
