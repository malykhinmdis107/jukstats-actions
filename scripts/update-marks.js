// scripts/update-marks.js
import admin from 'firebase-admin';
import fetch from 'node-fetch';
import fs from 'fs';

const credentialsPath = process.env.FIREBASE_CREDENTIALS_PATH;
const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(credentials)
});

const db = admin.firestore();
const API_BASE = 'https://papi.tanksblitz.ru/wotb';
const APP_ID = '0d89e594d5374a4eec6f3a671c80ed52';

async function updateAllMarks() {
    console.log('🔄 Начинаю обновление отметок...');
    
    const usersSnapshot = await db.collection('users').get();
    console.log(`📊 Найдено пользователей: ${usersSnapshot.size}`);
    
    for (const userDoc of usersSnapshot.docs) {
        const accountId = parseInt(userDoc.id);
        const nickname = userDoc.data().nickname;
        
        try {
            const url = `${API_BASE}/tanks/stats/?application_id=${APP_ID}&account_id=${accountId}`;
            const response = await fetch(url);
            const data = await response.json();
            
            if (data.status === 'ok' && data.data && data.data[accountId]) {
                const tanks = data.data[accountId];
                
                for (const tank of tanks) {
                    const tankId = tank.tank_id;
                    const battles = tank.all?.battles || 0;
                    const damage = tank.all?.damage_dealt || 0;
                    const mark = tank.mark_of_mastery || 0;
                    
                    // Сохраняем текущее состояние танка
                    const tankRef = db.collection(`users/${accountId}/tanks`).doc(tankId.toString());
                    await tankRef.set({
                        tank_id: tankId,
                        battles: battles,
                        damage: damage,
                        avg_damage: battles > 0 ? Math.round(damage / battles) : 0,
                        mark_of_mastery: mark,
                        last_update: Date.now()
                    }, { merge: true });
                    
                    // Сохраняем историю изменений
                    await db.collection(`users/${accountId}/marks_history`).add({
                        tank_id: tankId,
                        battles: battles,
                        damage: damage,
                        mark_of_mastery: mark,
                        timestamp: Date.now()
                    });
                }
                
                console.log(`✅ ${nickname}: ${tanks.length} танков`);
            } else {
                console.log(`⚠️ ${nickname}: нет данных`);
            }
        } catch(e) {
            console.error(`❌ Ошибка для ${nickname}:`, e.message);
        }
        
        // Задержка между запросами (чтобы не забанили API)
        await new Promise(r => setTimeout(r, 500));
    }
    
    console.log('🎉 Обновление завершено!');
}

updateAllMarks().then(() => process.exit(0));