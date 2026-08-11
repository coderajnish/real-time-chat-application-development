import { Router } from 'express';
import { clearMessages, deleteMessage, getMessages, postMessage } from '../controllers/messageController.js';

const router = Router();

router.get('/', getMessages);
router.post('/', postMessage);
router.delete('/:id', deleteMessage);
router.delete('/', clearMessages);

export default router;
