import { useDispatch } from 'react-redux'
import { register, login, getMe } from '../service/auth.api'
import { setUser, setLoading, setError } from '../auth.slice'

// Turns an axios error into { message, fieldErrors } so forms can show it.
function parseError(error, fallback) {
    const data = error.response?.data
    const fieldErrors = {}
    if (Array.isArray(data?.errors)) {
        data.errors.forEach(({ field, message }) => {
            if (field && !fieldErrors[field]) fieldErrors[field] = message
        })
    }
    let message = data?.message || null
    if (!message && !Object.keys(fieldErrors).length) {
        message = error.response ? fallback : 'Cannot reach the server. Check your connection.'
    }
    return { message, fieldErrors }
}

export function useAuth() {
    const dispatch = useDispatch()

    // Returns { ok: true } or { ok: false, message, fieldErrors }
    async function handleRegister({ name, email, username, password }) {
        dispatch(setError(null))
        try {
            await register({ name, email, username, password })
            return { ok: true }
        } catch (error) {
            const parsed = parseError(error, 'Registration failed')
            dispatch(setError(parsed.message))
            return { ok: false, ...parsed }
        }
    }

    // Returns { ok: true } or { ok: false, message, fieldErrors }
    async function handleLogin({ email, password }) {
        dispatch(setError(null))
        try {
            const data = await login({ email, password })
            dispatch(setUser(data.user))
            // fetch the full profile (email etc.) for the dashboard
            getMe().then((me) => dispatch(setUser(me.user))).catch(() => {})
            return { ok: true }
        } catch (error) {
            const parsed = parseError(error, 'Login failed')
            dispatch(setError(parsed.message))
            return { ok: false, ...parsed }
        }
    }

    async function handleGetMe() {
        try {
            dispatch(setLoading(true))
            const data = await getMe()
            dispatch(setUser(data.user))
        } catch {
            dispatch(setUser(null))
        } finally {
            dispatch(setLoading(false))
        }
    }

    return {
        handleRegister,
        handleLogin,
        handleGetMe,
    }
}
