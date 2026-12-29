# Optional recordings

When a recording exists it plays first. If it is missing or fails, the phone's own voice reads the text instead.

**Say exactly the words in the table, with nothing added or left out.** The recording must match the screen. If the app text changes, `npm run test` fails until this file is updated; then record that file again.

- Save each file as MP3 under `public/audio/`, using the name shown.
- Run `npm run build` afterwards (restart `npm run dev` if you use it). Files added later are not picked up until then.
- Say the area letter A as "إيه" and B as "بي".
- The files in `ar/` now are the Windows voice Microsoft Hoda (ar-EG), made on a team laptop. Replace any of them with your own recording under the same name. Do not use recordings you have no right to share.

Some screens have no recording because they name a place the recording would not, such as "under examination" with a room number. The phone's own voice reads those.

## Arabic

| File | Exact words |
|---|---|
| `ar/status-registered.mp3` | تم تسجيل زيارتك. سيرشدك الطاقم إلى التقييم الأولي. |
| `ar/status-assessed.mp3` | تم تقييمك الأولي. سيخبرك الطاقم بمكان الانتظار. |
| `ar/status-waiting.mp3` | أنت في قائمة الانتظار. عند مناداتك سيظهر رقم الغرفة هنا. انتبه أيضًا لنداء الطاقم. |
| `ar/status-waiting-A.mp3` | أنت في قائمة الانتظار. مكانك الآن: منطقة الانتظار A. عند مناداتك سيظهر رقم الغرفة هنا. انتبه أيضًا لنداء الطاقم. |
| `ar/status-waiting-B.mp3` | أنت في قائمة الانتظار. مكانك الآن: منطقة الانتظار B. عند مناداتك سيظهر رقم الغرفة هنا. انتبه أيضًا لنداء الطاقم. |
| `ar/status-called-1.mp3` | تم نداؤك. مكانك الآن: غرفة الفحص 1. توجّه إلى الغرفة الآن. اطلب المساعدة من أي موظف إذا لم تجدها. |
| `ar/status-called-2.mp3` | تم نداؤك. مكانك الآن: غرفة الفحص 2. توجّه إلى الغرفة الآن. اطلب المساعدة من أي موظف إذا لم تجدها. |
| `ar/status-called-3.mp3` | تم نداؤك. مكانك الآن: غرفة الفحص 3. توجّه إلى الغرفة الآن. اطلب المساعدة من أي موظف إذا لم تجدها. |
| `ar/status-in-examination.mp3` | أنت مع الطاقم الطبي. سيخبرك الطاقم بما سيحدث بعد ذلك. |
| `ar/status-additional-tests.mp3` | لديك فحوصات إضافية. اتبع توجيهات الطاقم إلى مكان الفحص. |
| `ar/status-completed.mp3` | اكتملت زيارتك. اسأل الطاقم قبل المغادرة إذا كان لديك أي استفسار. |
| `ar/room-1.mp3` | يرجى التوجه إلى غرفة الفحص رقم 1. |
| `ar/room-2.mp3` | يرجى التوجه إلى غرفة الفحص رقم 2. |
| `ar/room-3.mp3` | يرجى التوجه إلى غرفة الفحص رقم 3. |
| `ar/report-question.mp3` | هل تريد إبلاغ الطاقم أن حالتك تغيّرت؟ سيظهر بلاغك للطاقم مع رقم زيارتك. لا تحتاج إلى كتابة أي شيء. |
| `ar/report-sent.mp3` | وصل بلاغك إلى النظام. سيظهر لك هنا عندما يؤكد الطاقم استلامه. إرسال البلاغ لا يعني أنك خضعت لتقييم طبي. |
| `ar/report-failed.mp3` | لم يتأكد إرسال بلاغك. توجّه إلى أقرب موظف الآن، أو حاول الإرسال مرة أخرى. |
| `ar/report-acknowledged.mp3` | أكّد الطاقم استلام بلاغك. هذا التأكيد ليس تقييمًا طبيًا. |
| `ar/report-reviewed.mp3` | سجّل أحد أفراد الطاقم أن بلاغك تمت مراجعته. |
| `ar/report-unconfirmed.mp3` | لم يؤكد الطاقم استلام بلاغك بعد. توجّه إلى أقرب موظف الآن. |
| `ar/report-off.mp3` | إذا تغيّرت حالتك، تحدّث مع أقرب موظف فورًا |
| `ar/feedback-question.mp3` | كيف كانت تجربتك اليوم؟ التقييم اختياري، ولا نطلب أي معلومات طبية. |
| `ar/feedback-thanks.mp3` | وصل تقييمك. شكرًا لك |
| `ar/route-A-1.mp3` | اخرج من منطقة الانتظار A وانعطف يسارًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يسارًا. ستجد غرفة الفحص 1 على يمينك. |
| `ar/route-A-2.mp3` | اخرج من منطقة الانتظار A وانعطف يسارًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يسارًا. ستجد غرفة الفحص 2 على يمينك. |
| `ar/route-A-3.mp3` | اخرج من منطقة الانتظار A وانعطف يسارًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يمينًا. ستجد غرفة الفحص 3 على يسارك. |
| `ar/route-B-1.mp3` | اخرج من منطقة الانتظار B وانعطف يمينًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يسارًا. ستجد غرفة الفحص 1 على يمينك. |
| `ar/route-B-2.mp3` | اخرج من منطقة الانتظار B وانعطف يمينًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يسارًا. ستجد غرفة الفحص 2 على يمينك. |
| `ar/route-B-3.mp3` | اخرج من منطقة الانتظار B وانعطف يمينًا. عند التقاطع القريب من غرفة الفحص 2، انعطف يمينًا. ستجد غرفة الفحص 3 على يسارك. |
| `ar/help.mp3` | أحتاج مساعدة من فضلك |

## English (optional)

| File | Exact words |
|---|---|
| `en/status-registered.mp3` | Your visit is registered. Staff will guide you to the initial assessment. |
| `en/status-assessed.mp3` | Your initial assessment is done. Staff will tell you where to wait. |
| `en/status-waiting.mp3` | You are waiting for staff. When you are called, the room number appears here. Listen for staff calling too. |
| `en/status-waiting-A.mp3` | You are waiting for staff. Your place now: Waiting Area A. When you are called, the room number appears here. Listen for staff calling too. |
| `en/status-waiting-B.mp3` | You are waiting for staff. Your place now: Waiting Area B. When you are called, the room number appears here. Listen for staff calling too. |
| `en/status-called-1.mp3` | You have been called. Your place now: Examination Room 1. Go to the room now. Ask any staff member if you cannot find it. |
| `en/status-called-2.mp3` | You have been called. Your place now: Examination Room 2. Go to the room now. Ask any staff member if you cannot find it. |
| `en/status-called-3.mp3` | You have been called. Your place now: Examination Room 3. Go to the room now. Ask any staff member if you cannot find it. |
| `en/status-in-examination.mp3` | You are with the medical staff. Staff will tell you what happens next. |
| `en/status-additional-tests.mp3` | You have additional tests. Follow staff directions to the test location. |
| `en/status-completed.mp3` | Your visit is complete. Ask staff before leaving if you have any questions. |
| `en/room-1.mp3` | Please proceed to examination room 1. |
| `en/room-2.mp3` | Please proceed to examination room 2. |
| `en/room-3.mp3` | Please proceed to examination room 3. |
| `en/report-question.mp3` | Tell the staff that your condition has changed? Staff will see your report with your visit number. You do not need to write anything. |
| `en/report-sent.mp3` | Your report was received. You will see here when staff confirm they received it. Sending a report is not a medical assessment. |
| `en/report-failed.mp3` | Your report was not confirmed. Speak to the nearest staff member now, or try sending again. |
| `en/report-acknowledged.mp3` | Staff confirmed they received your report. This is not a medical assessment. |
| `en/report-reviewed.mp3` | A staff member marked your report as reviewed. |
| `en/report-unconfirmed.mp3` | Staff have not confirmed your report yet. Go to the nearest staff member now. |
| `en/report-off.mp3` | If your condition changes, speak to the nearest staff member immediately |
| `en/feedback-question.mp3` | How was your experience today? Rating is optional, and we do not ask for medical information. |
| `en/feedback-thanks.mp3` | Your rating was received. Thank you |
| `en/route-A-1.mp3` | Leave Waiting Area A and turn left. At the junction near Examination Room 2, turn left. Examination Room 1 is on your right. |
| `en/route-A-2.mp3` | Leave Waiting Area A and turn left. At the junction near Examination Room 2, turn left. Examination Room 2 is on your right. |
| `en/route-A-3.mp3` | Leave Waiting Area A and turn left. At the junction near Examination Room 2, turn right. Examination Room 3 is on your left. |
| `en/route-B-1.mp3` | Leave Waiting Area B and turn right. At the junction near Examination Room 2, turn left. Examination Room 1 is on your right. |
| `en/route-B-2.mp3` | Leave Waiting Area B and turn right. At the junction near Examination Room 2, turn left. Examination Room 2 is on your right. |
| `en/route-B-3.mp3` | Leave Waiting Area B and turn right. At the junction near Examination Room 2, turn right. Examination Room 3 is on your left. |
| `en/help.mp3` | I need help, please |
