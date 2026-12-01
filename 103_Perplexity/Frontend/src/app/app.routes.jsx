import { createBrowserRouter } from "react-router-dom";
import Login from "../features/auth/pages/Login.jsx";
import Register from "../features/auth/pages/Register.jsx";
import Dashboard from "../features/chat/pages/dashboard.jsx";
import Protected from "../features/auth/components/protected.jsx";
import { Navigate } from "react-router-dom";


export const router = createBrowserRouter([
    {
        path: "/login",
        element: <Login />,
    },

    {
        path: "/register",
        element: <Register />,
    },

    // {
    //     path: "/",
    //     element: <div>Home Page</div>,
    // },

    {
        path: "/",
        element: <Protected>
            <Dashboard />
        </Protected>
    },

    // same app shell, different page in the main area
    ...["/library", "/images", "/discover", "/finance"].map((path) => ({
        path,
        element: <Protected>
            <Dashboard />
        </Protected>
    })),

    {
        path: "/dashboard",
        element: <Navigate to="/" replace />
    }
])