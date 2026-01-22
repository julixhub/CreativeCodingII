/** SETUP & VARIABLEN **/
const videoElement = document.getElementById('input_video');
const canvasElement = document.getElementById('output_canvas');
const canvasCtx = canvasElement.getContext('2d');
const pointer = document.getElementById('hand-pointer'); // Der rote/grüne Punkt im 3D-Raum
const ui = document.getElementById('ui-overlay');
const container = document.getElementById('bottle-container');

// Nachrichten, die erscheinen, wenn auf eine Flasche geklickt wird
const messages = ["Du schaffst das!", "Viel Erfolg!", "Pause genießen!", "Bleib dran!"];

/** MEDIAPIPE HANDS KONFIGURATION **/
const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

// Einstellungen: Nur eine Hand erkennen, hohe Sicherheit bei der Erkennung (0.7)
hands.setOptions({ 
    maxNumHands: 1, 
    modelComplexity: 1, 
    minDetectionConfidence: 0.7 
});

/** HAUPTSCHLEIFE: Verarbeitung der Kamera-Ergebnisse **/
hands.onResults((results) => {
    // 1. Canvas leeren und Kamerabild zeichnen
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);
    
    // 2. Prüfen, ob Hand-Landmarks (Punkte) gefunden wurden
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        const index = landmarks[8]; // Zeigefinger-Spitze
        const thumb = landmarks[4]; // Daumen-Spitze

        // 3. Mapping: Kamera-Koordinaten (0 bis 1) in 3D-Raum-Koordinaten werden umgerechnet
        // Die Faktoren (22 und 12) skalieren die Bewegung passend zum 3D-Sichtfeld
        const x = (0.5 - index.x) * 22;
        const y = (0.5 - index.y) * 12 + 1.5; 
        const z = -5; // Fixe Tiefe im Raum

        // Den 3D-Pointer an die berechnete Position setzen
        pointer.setAttribute('position', `${x} ${y} ${z}`);
    
        // 4. Pinch-Geste (Klick-Logik): Abstand zwischen Daumen und Zeigefinger messen
        const dist = Math.hypot(index.x - thumb.x, index.y - thumb.y);
        
        if (dist < 0.05) { // Wenn Finger nah beieinander sind
            pointer.setAttribute('color', '#00FF00'); // Pointer wird GRÜN (aktiv)
            checkHit(x, y); // Kollision mit Flaschen prüfen
        } else {
            pointer.setAttribute('color', '#FF0000'); // Pointer ist ROT (passiv)
        }
    }
    canvasCtx.restore();
});

// Kamera-Input starten
const camera = new Camera(videoElement, {
    onFrame: async () => { await hands.send({image: videoElement}); },
    width: 640, height: 480
});
camera.start();

/** SPIEL-LOGIK: Flaschen werden erstellt **/
function spawn() {
    for(let i=0; i<12; i++) {
        const b = document.createElement('a-entity');
        b.setAttribute('class', 'bottle');
        
        // Zufällige X-Position im Wasser
        const bx = (Math.random()-0.5)*18;
        const bz = -5;
        
        b.setAttribute('position', `${bx} 0.15 ${bz}`);
        
        // Grafische Darstellung der Flasche (Zylinder-Kombination)
        b.innerHTML = `
            <a-entity rotation="0 0 90">
                <a-cylinder radius="0.12" height="0.5" color="#1e3a1a" opacity="0.9"></a-cylinder>
                <a-cylinder position="0 0.35 0" radius="0.04" height="0.2" color="#1e3a1a"></a-cylinder>
            </a-entity>
        `;

        // Animation: Die Flasche schaukelt leicht auf und ab (Schwimm-Effekt)
        b.setAttribute('animation', `
            property: position; from: ${bx} 0.1 ${bz}; to: ${bx} 0.25 ${bz}; 
            dir: alternate; dur: ${2500 + Math.random()*1000}; easing: easeInOutSine; loop: true
        `);
        container.appendChild(b);
    }
}

/** KOLLISIONSPRÜFUNG **/
function checkHit(hx, hy) {
    const bottles = document.querySelectorAll('.bottle');
    bottles.forEach(b => {
        // Ignorieren, wenn die Flasche bereits getroffen wurde
        if (b.getAttribute('data-hit')) return;

        // Welt-Position der Flasche abrufen
        const bPos = new THREE.Vector3();
        b.object3D.getWorldPosition(bPos);
        
        // Abstand zwischen Pointer (hx, hy) und Flasche berechnen
        const d = Math.hypot(hx - bPos.x, hy - bPos.y);

        if (d < 1.0) { // Wenn Treffer (innerhalb der Hitbox)
            b.setAttribute('data-hit', 'true');
            
            // Effekte auslösen
            createFirework(bPos.x, bPos.y + 0.5, bPos.z); // Goldene Partikel
            showMsg(bPos.x, bPos.y + 1.5, bPos.z);        // Motivations-Text
            
            // Flasche schrumpfen lassen und dann aus dem DOM entfernen
            b.setAttribute('animation__die', 'property: scale; to: 0 0 0; dur: 200');
            setTimeout(() => { if(b.parentNode) b.parentNode.removeChild(b); }, 200);
        }
    });
}

/** EFFEKT: Feuerwerk (Partikel-Animation) **/
function createFirework(x, y, z) {
    for (let i = 0; i < 20; i++) {
        const p = document.createElement('a-sphere');
        p.setAttribute('radius', '0.05');
        p.setAttribute('position', `${x} ${y} ${z}`);
        p.setAttribute('color', 'gold');
        p.setAttribute('material', 'shader: flat; emissive: gold');
        
        // Partikel fliegen in zufällige Richtungen
        const tx = x + (Math.random()-0.5)*4;
        const ty = y + (Math.random()-0.5)*4;
        
        p.setAttribute('animation', `property: position; to: ${tx} ${ty} ${z}; dur: 800; easing: easeOutExpo`);
        p.setAttribute('animation__scale', 'property: scale; to: 0 0 0; dur: 800');
        
        document.querySelector('a-scene').appendChild(p);
        
        // Nach der Animation Partikel wieder löschen
        setTimeout(() => p.parentNode && p.parentNode.removeChild(p), 800);
    }
}

/** EFFEKT: Textanzeige **/
function showMsg(x, y, z) {
    const disp = document.getElementById('message-display');
    const txt = document.getElementById('message-text');
    
    // Zufällige Nachricht wählen
    txt.setAttribute('value', messages[Math.floor(Math.random()*messages.length)]);
    
    // Nachricht an Position anzeigen und einblenden 
    disp.setAttribute('position', `${x} ${y} ${z}`);
    disp.setAttribute('scale', '1 1 1');
    disp.setAttribute('animation', 'property: scale; from: 0 0 0; to: 1 1 1; dur: 500; easing: easeOutBack');
    
    // Nach 3,5 Sekunden wieder ausblenden
    setTimeout(() => {
        disp.setAttribute('scale', '0 0 0');
    }, 3500);
}

// Initialisierung: Flaschen erstellen
spawn();