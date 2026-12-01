import {Router} from 'express';
import { sendMessage, getChats, getMessages, deleteChat, updateChat, getModels, setMessageFeedback } from '../controller/chat.controller.js';
import {authUser} from '../middleware/auth.middleware.js';

const chatRouter = Router();

chatRouter.get("/models", authUser, getModels); //models the user can pick
chatRouter.post("/message", authUser, sendMessage);  //talk to ai
chatRouter.get("/", authUser, getChats); //retrieve all chats for a user that they have previously had with the ai
chatRouter.get("/chats/:chatId/messages", authUser, getMessages); //retrieve all messages for a specific chat that the user has previously had with the ai
chatRouter.patch("/chats/:chatId", authUser, updateChat); //pin, rename or archive a chat
chatRouter.patch("/messages/:messageId/feedback", authUser, setMessageFeedback); //like / dislike an answer
chatRouter.delete("/delete/:chatId", authUser, deleteChat); //delete a specific chat and all messages associated with it


export default chatRouter;

