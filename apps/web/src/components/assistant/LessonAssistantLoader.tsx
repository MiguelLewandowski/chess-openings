'use client'

import dynamic from 'next/dynamic'

// Its script and its style are apart: a lesson of a course without the assistant downloads none of it.
export const LessonAssistant = dynamic(() => import('./LessonAssistant').then((file) => file.LessonAssistant))
