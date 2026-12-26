;; ============================================================
;;  EXPORT-STL-BY-LAYER  (exportstl_by_layer.lsp)
;;
;;  Agrupa todos los 3DSOLID del dibujo por layer y exporta
;;  un archivo .STL por layer usando el nombre del layer.
;;  Proy_ -> proyectos; Geo_ -> geologia; los demas -> models.
;;  Contour* -> curvas WCS en superficie.json.
;;  Proy_Diseno_Semanal o Proy_Diseno_Semanal_* -> 3DPOLY con Xdata en Proy_Diseno_Semanal.json.
;;  Proy_Diseno_General_* -> proyectos completos en Proy_Diseno_General.json.
;;  Genera models.json con las categorias y la referencia de superficie.
;;  Los STL conservan el prefijo para evitar colisiones.
;;
;;  Revision: exportacion sin aislamiento de capas (corrige Invalid layer).
;;  Comandos: EXPORTSTL (Todo/General/Semanal/Elegir), EXPORTGENERAL y EXPORTSEMANAL (alias: EXPORTPROY y EXPORTPLAN).
;;  Plan mensual: Proyecto_Diseno_Semanal_MM-AA (alias Proy_Diseno_Semanal_MM-AA).
;;  Un solo Proy_Diseno_Semanal.json conserva las lineas separadas por mes.
;;  AutoCAD 2020–2026  |  Héctor © 2025
;; ============================================================

(vl-load-com)

;; Los modos General y Semanal no consultan ni exporta solidos ni curvas de nivel.
(defun c:EXPORTSTL (/ option)
  (princ "\nTodo: STL, superficie y ambos disenos. General: proyectos completos. Semanal: plan por semanas. Elegir: solo STL de solidos elegidos.")
  (initget "Todo General Semanal Elegir")
  (setq option (getkword "\nExportar [Todo/General/Semanal/Elegir] <Todo>: "))
  (cond ((equal option "Elegir") (c:EXPORTSELECCION)) ((equal option "Semanal") (c:EXPORTSEMANAL)) ((equal option "General") (c:EXPORTGENERAL)) (T (stl:export-all)))
  (princ)
)


;; Exportacion parcial: no modifica los JSON existentes.
(defun c:EXPORTSELECCION (/ ss i ent layTable pair group outDir path
                            origFiledia count failed answer *error*)
  (setq origFiledia (getvar "FILEDIA"))
  (defun *error* (msg)
    (setvar "FILEDIA" origFiledia)
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*EXIT*")))
      (princ (strcat "\nError: " msg)))
    (princ))
  (setq ss (ssget "_I" '((0 . "3DSOLID"))))
  (if (null ss)
    (progn
      (princ "\nSelecciona los solidos 3D que deseas exportar: ")
      (setq ss (ssget '((0 . "3DSOLID"))))))
  (cond
    ((null ss) (princ "\nNo se seleccionaron solidos 3D."))
    ((setq outDir (stl:browse-for-folder "Carpeta de destino para los STL seleccionados"))
      (if (not (wcmatch (substr outDir (strlen outDir) 1) "[/\\]"))
        (setq outDir (strcat outDir "\\")))
      (setq i 0 count 0 failed 0)
      (repeat (sslength ss)
        (setq ent (ssname ss i) i (1+ i)
              layTable (stl:push-assoc layTable (cdr (assoc 8 (entget ent))) ent)))
      (setvar "FILEDIA" 0)
      (foreach pair layTable
        (setq group (ssadd)
              path (strcat outDir (car pair) ".stl") answer "Si")
        (foreach ent (cdr pair) (ssadd ent group))
        (if (findfile path)
          (progn
            (initget "Si No")
            (setq answer (getkword (strcat "\nYa existe " (car pair) ".stl. Reemplazar con la seleccion [Si/No] <No>: ")))))
        (if (equal answer "Si")
          (progn
            (princ (strcat "\nExportando [" (car pair) "] ..."))
            (if (stl:write-stl group path)
              (setq count (1+ count))
              (setq failed (1+ failed))))
          (setq failed (1+ failed))))
      (princ (strcat "\nSTL exportados: " (itoa count)
                     "; omitidos o fallidos: " (itoa failed)
                     ". JSON sin cambios.")))
    (T (princ "\nCancelado.")))
  (setvar "FILEDIA" origFiledia)
  (princ))

(defun stl:export-all ( / outDir ss i ent layName layTable
                       modelLists jsonPath fh origFiledia
                       pair category stlPath fileName count failed name contourTable surfacePath manifestWritten planData planPath projectData projectPath *error* )
  (setq origFiledia (getvar "FILEDIA") stl:*design-errors* (ssadd))
  ;; Restaura FILEDIA incluso si se interrumpe el comando.
  (defun *error* ( msg )
    (if fh (progn (close fh) (setq fh nil)))
    (setvar "FILEDIA" origFiledia)
    (if (and msg (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*EXIT*")))
      (princ (strcat "\nError: " msg))
    )
    (princ)
  )

  (setvar "FILEDIA" 0)

  ;; ── 1. Carpeta de salida — diálogo nativo Windows ────────
  (setq outDir (stl:browse-for-folder "Selecciona carpeta de destino para los STL"))
  (if (null outDir)
    (progn (princ "\nCancelado.") (setvar "FILEDIA" origFiledia) (exit))
  )
  ;; Asegurar barra final
  (if (not (wcmatch (substr outDir (strlen outDir) 1) "[/\\]"))
    (setq outDir (strcat outDir "\\"))
  )

  ;; ── 2. Buscar todos los 3DSOLID ──────────────────────────
  (setq ss (ssget "_X" '((0 . "3DSOLID"))))
  (setq contourTable (stl:contour-table) planData (stl:plan-data) projectData (stl:project-data))
  (if (and (null ss) (null contourTable) (null (cdr planData)) (= 0 (car planData)) (null (cdr projectData)) (= 0 (car projectData)))
    (progn (princ "\nNo se encontraron solidos, Contour* ni lineas Proy_Diseno_General_* / Proy_Diseno_Semanal_*.") (exit))
  )
  (princ (strcat "\n" (itoa (if ss (sslength ss) 0)) " solido(s) encontrado(s)."))

  ;; ── 3. Agrupar entidades por layer ───────────────────────
  (setq layTable (list))
  (setq i 0)
  (if ss (repeat (sslength ss)
    (setq ent     (ssname ss i)
          layName (cdr (assoc 8 (entget ent))))
    (setq layTable (stl:push-assoc layTable layName ent))
    (setq i (1+ i))
  ))
  (princ (strcat "\n" (itoa (length layTable)) " layer(s) con sólidos."))

  ;; No es necesario cambiar layers: STLOUT recibe los solidos de cada grupo.

  ;; ── 5. Exportar un STL por layer ─────────────────────────
  (setq modelLists (list (cons "models" nil) (cons "geologia" nil) (cons "proyectos" nil))
        count 0 failed 0)

  (foreach pair layTable
    (setq layName (car pair))
    (princ (strcat "\n  → Exportando [" layName "] ..."))

    ;; Seleccion explicita por capa; sin aislar ni modificar layers.

    ;; Reconstruir selection set solo con las entidades de este layer
    (setq ss (ssadd))
    (foreach ent (cdr pair) (ssadd ent ss))

    ;; Exportar STL
    (setq stlPath (strcat outDir layName ".stl"))
    (setq fileName (strcat layName ".stl")
          category (stl:category layName))
    (if (stl:write-stl ss stlPath)
      (setq modelLists (stl:push-assoc modelLists category fileName)
            count (1+ count))
      (setq failed (1+ failed)))
  )

  (setq surfacePath (strcat outDir "superficie.json"))
  (if (or contourTable (not (findfile surfacePath)))
    (if (not (stl:write-surface contourTable surfacePath))
      (setq failed (1+ failed))))

  (setq planPath (strcat outDir "Proy_Diseno_Semanal.json"))
  (if (> (car planData) 0)
    (progn (setq failed (1+ failed))
      (princ "\nHay lineas de plan invalidas. Se conserva Proy_Diseno_Semanal.json anterior."))
    (if (cdr planData)
      (if (not (stl:write-plan (cdr planData) planPath)) (setq failed (1+ failed)))))

  (setq projectPath (strcat outDir "Proy_Diseno_General.json"))
  (if (> (car projectData) 0)
    (progn (setq failed (1+ failed))
      (princ "\nHay proyectos generales invalidos. Se conserva Proy_Diseno_General.json anterior."))
    (if (cdr projectData)
      (if (not (stl:write-plan (cdr projectData) projectPath)) (setq failed (1+ failed)))))

  ;; Escribir models.json cuando todas las exportaciones terminaron.
  ;; Un dibujo de curvas conserva el manifiesto de solidos que ya exista.
  (setq jsonPath (strcat outDir "models.json"))
  (if (and (= failed 0) (or layTable (not (findfile jsonPath))))
    (progn
      (setq jsonPath (strcat outDir "models.json")
            fh (open jsonPath "w"))
      (if (null fh) (progn (princ "\nNo se pudo abrir models.json para escritura.") (exit)))
      (write-line "{" fh)
      (stl:write-json-array fh "models" (cdr (assoc "models" modelLists)) T)
      (stl:write-json-array fh "geologia" (cdr (assoc "geologia" modelLists)) T)
      (stl:write-json-array fh "proyectos" (cdr (assoc "proyectos" modelLists)) T)
      (write-line "  \"superficie\": \"superficie.json\", " fh)
      (write-line "  \"planDiseno\": \"Proy_Diseno_Semanal.json\"," fh)
      (write-line "  \"proyectosDiseno\": \"Proy_Diseno_General.json\"" fh)
      (write-line "}" fh)
      (close fh)
      (setq fh nil manifestWritten T)))


  (setvar "FILEDIA" origFiledia)
  (princ (strcat "\n\n✓ " (itoa count)
                 " STL exportado(s) en: " outDir))
  (if (and (= failed 0) manifestWritten)
    (princ (strcat "\nmodels.json generado: "
      (itoa (length (cdr (assoc "models" modelLists)))) " topografia, "
      (itoa (length (cdr (assoc "geologia" modelLists)))) " geologia, "
      (itoa (length (cdr (assoc "proyectos" modelLists)))) " proyectos."))
    (if (= failed 0)
      (princ "\nSuperficie exportada. Se conserva el models.json de los solidos existentes.")
      (princ (strcat "\nFallaron " (itoa failed) " exportaciones. Se conserva el models.json anterior."))))
  (princ)
)

(defun stl:contour-table (/ selection index entity data name flags table)
  (setq selection (ssget "_X" '((0 . "LWPOLYLINE,POLYLINE"))))
  (if selection
    (progn
      (setq index 0)
      (repeat (sslength selection)
        (setq entity (ssname selection index)
              data (entget entity)
              name (cdr (assoc 8 data))
              flags (cond ((cdr (assoc 70 data))) (T 0))
              index (1+ index))
        (if (and (= (substr (strcase name) 1 7) "CONTOUR") (= 0 (logand flags 80)))
          (setq table (stl:push-assoc table name entity))))))
  table
)

;; Solo los tramos curvos se discretizan, con tolerancia 0.02 unidades.
;; Los tramos rectos conservan todos sus vertices originales.
(defun stl:curve-sample (entity start end a b depth / mid m q1 q3 c1 c3)
  (setq mid (/ (+ start end) 2.0)
        m (vlax-curve-getPointAtParam entity mid)
        q1 (vlax-curve-getPointAtParam entity (/ (+ start mid) 2.0))
        q3 (vlax-curve-getPointAtParam entity (/ (+ mid end) 2.0))
        c1 (mapcar '(lambda (x y) (+ (* x 0.75) (* y 0.25))) a b)
        c3 (mapcar '(lambda (x y) (+ (* x 0.25) (* y 0.75))) a b))
  (if (and (< depth 12)
        (> (max (distance m (mapcar '(lambda (x y) (/ (+ x y) 2.0)) a b))
                (distance q1 c1) (distance q3 c3)) 0.02))
    (append (stl:curve-sample entity start mid a m (1+ depth))
            (stl:curve-sample entity mid end m b (1+ depth)))
    (list b))
)

(defun stl:contour-points (entity / data flags elevation records item vertex point record next points index samples start end a b)
  (setq data (entget entity)
        flags (cond ((cdr (assoc 70 data))) (T 0)))
  (if (and (= "POLYLINE" (cdr (assoc 0 data))) (/= 0 (logand flags 6)))
    (progn
      (setq start (vlax-curve-getStartParam entity)
            end (vlax-curve-getEndParam entity)
            a (vlax-curve-getPointAtParam entity start)
            points (list a))
      (while (< start end)
        (setq b (vlax-curve-getPointAtParam entity (min end (+ start 1.0))))
        (foreach point (stl:curve-sample entity start (min end (+ start 1.0)) a b 0)
          (setq points (cons point points)))
        (setq a b start (min end (+ start 1.0))))
      (reverse points))
    (progn
      (if (= "LWPOLYLINE" (cdr (assoc 0 data)))
        (progn
          (setq elevation (cond ((cdr (assoc 38 data))) (T 0.0)))
          (foreach item data
            (cond
              ((= 10 (car item))
                (setq point (trans (list (cadr item) (caddr item) elevation) entity 0)
                      records (cons (list point 0.0) records)))
              ((and (= 42 (car item)) records)
                (setq records (cons (list (caar records) (cdr item)) (cdr records)))))))
        (progn
          (setq elevation (cond ((caddr (cdr (assoc 10 data)))) (T 0.0))
                vertex (entnext entity))
          (while (and vertex (/= "SEQEND" (cdr (assoc 0 (setq item (entget vertex))))))
            (if (= "VERTEX" (cdr (assoc 0 item)))
              (progn
                (setq point (cdr (assoc 10 item)))
                (if (= 0 (logand flags 8))
                  (setq point (trans (list (car point) (cadr point) elevation) entity 0)))
                (setq records (cons (list point (cond ((cdr (assoc 42 item))) (T 0.0))) records))))
            (setq vertex (entnext vertex)))))
      (setq records (reverse records))
      (if records
        (progn
          (if (= 1 (logand flags 1)) (setq records (append records (list (car records)))))
          (setq points (list (caar records)) index 0)
          (while (cdr records)
            (setq record (car records) next (cadr records))
            (setq samples (if (equal (cadr record) 0.0 1e-12)
              (list (car next))
              (stl:curve-sample entity index (1+ index) (car record) (car next) 0)))
            (foreach point samples (setq points (cons point points)))
            (setq records (cdr records) index (1+ index)))
          (reverse points)))))
)

(defun stl:surface-content (stream table / pair entity first-layer first-curve first-point points point closed processed)
  (write-line "{\"version\":1,\"capas\":[" stream)
  (setq first-layer T processed 0)
  (foreach pair table
    (if (not first-layer) (write-line "," stream))
    (setq first-layer nil first-curve T)
    (write-line (strcat "{\"nombre\":" (stl:json-string (car pair)) ",\"curvas\":[") stream)
    (foreach entity (cdr pair)
      (setq points (stl:contour-points entity))
      (if (> (length points) 1)
        (progn
          (if (not first-curve) (write-line "," stream))
          (setq first-curve nil first-point T
                closed (= 1 (logand (cond ((cdr (assoc 70 (entget entity)))) (T 0)) 1)))
          (write-line (strcat "{\"cerrada\":" (if closed "true" "false") ",\"vertices\":[") stream)
          (foreach point points
            (if (not first-point) (write-line "," stream))
            (setq first-point nil)
            (write-line (strcat "[" (stl:coordinate (car point)) ","
              (stl:coordinate (cadr point)) "," (stl:coordinate (caddr point)) "]") stream))
          (write-line "]}" stream)
          (setq processed (1+ processed))
          (if (= 0 (rem processed 25))
            (princ (strcat "\nCurvas exportadas: " (itoa processed)))))))
    (write-line "]}" stream)
    (princ (strcat "\nSuperficie: " (car pair))))
  (write-line "]}" stream)
)

(defun stl:coordinate (value)
  (vl-string-translate "," "." (rtos value 2 8))
)

(defun stl:write-surface (table path / temporary stream result old-dimzin backup)
  (setq temporary (vl-filename-mktemp "minecad-surface-" (vl-filename-directory path) ".json")
        stream (open temporary "w")
        old-dimzin (getvar "DIMZIN"))
  (if stream
    (progn
      (setvar "DIMZIN" 0)
      (setq result (vl-catch-all-apply 'stl:surface-content (list stream table)))
      (close stream)
      (setvar "DIMZIN" old-dimzin)
      (if (vl-catch-all-error-p result)
        (progn (vl-file-delete temporary)
          (princ (strcat "\nNo se exporto superficie: " (vl-catch-all-error-message result))) nil)
        (progn
          (if (findfile path)
            (progn
              (setq backup (vl-filename-mktemp "minecad-surface-backup-" (vl-filename-directory path) ".json"))
              (if (findfile backup) (vl-file-delete backup))
              (if (not (vl-file-rename path backup))
                (progn (vl-file-delete temporary) (setq temporary nil)))))
          (if (and temporary (vl-file-rename temporary path))
            (progn (if backup (vl-file-delete backup)) T)
            (progn
              (if backup (vl-file-rename backup path))
              (if temporary (vl-file-delete temporary))
              (princ "\nNo se pudo reemplazar superficie.json.") nil)))))
    nil)
)


(defun stl:category (name / upper)
  (setq upper (strcase name))
  (cond
    ((= (substr upper 1 5) "PROY_") "proyectos")
    ((= (substr upper 1 4) "GEO_") "geologia")
    (T "models"))
)

(defun stl:json-hex4 (code / result)
  (setq result "")
  (repeat 4
    (setq result (strcat (substr "0123456789abcdef" (1+ (rem code 16)) 1) result)
          code (fix (/ code 16))))
  result
)

;; Escapes ASCII JSON para nombres con comillas, barras y acentos.
(defun stl:json-string (text / result code)
  (setq result "\"")
  (foreach code (vl-string->list text)
    (setq result (strcat result
      (cond
        ((= code 34) "\\\"")
        ((= code 92) "\\\\")
        ((or (< code 32) (>= code 127))
          (if (> code 65535)
            (strcat "\\u" (stl:json-hex4 (+ 55296 (fix (/ (- code 65536) 1024))))
                    "\\u" (stl:json-hex4 (+ 56320 (rem (- code 65536) 1024))))
            (strcat "\\u" (stl:json-hex4 code))))
        (T (chr code))))))
  (strcat result "\"")
)

(defun stl:write-json-array (stream key names trailing / remaining name)
  (write-line (strcat "  " (stl:json-string key) ": [") stream)
  (setq remaining (length names))
  (foreach name names
    (setq remaining (1- remaining))
    (write-line (strcat "    " (stl:json-string name) (if (> remaining 0) "," "")) stream))
  (write-line (strcat "  ]" (if trailing "," "")) stream)
)

;; ============================================================
;;  stl:push-assoc
;;  Agrega VAL a la lista asociada con KEY en ALIST.
;; ============================================================
(defun stl:push-assoc ( alist key val / pair )
  (setq pair (assoc key alist))
  (if pair
    (subst (cons key (append (cdr pair) (list val))) pair alist)
    (append alist (list (cons key (list val))))
  )
)


;; ============================================================
;;  stl:write-stl
;;  Firma probada: "_.STLOUT" ss "" "Y" ruta
;;  "Y" confirma formato binario sin diálogo.
;;  Verifica que el archivo haya sido creado.
;; ============================================================
(defun stl:write-stl ( ss stlPath / )
  (if (findfile stlPath) (vl-file-delete stlPath))
  (command "_.STLOUT" ss "" "_Y" stlPath)
  (if (findfile stlPath)
    (progn (princ " [OK]") T)
    (progn (princ " [!] no se genero el archivo") nil)
  )
)


;; ============================================================
;;  stl:browse-for-folder
;;  Dialogo Windows con raiz Escritorio: permite navegar por todo el equipo.
;;  81 = solo carpetas fisicas (1) + campo de ruta (16) + UI ampliada (64).
;;  El ultimo 0 es ssfDESKTOP; DWGPREFIX restringia la navegacion al DWG.
;;  Retorna string con la ruta o nil si el usuario cancela.
;; ============================================================
(defun stl:browse-for-folder ( titulo / shell folder item path )
  (setq shell  (vla-GetInterfaceObject
                 (vlax-get-acad-object)
                 "Shell.Application")
        folder (vlax-invoke shell 'BrowseForFolder
                  0 titulo 81 0)
  )
  (if folder
    (progn
      (setq item (vlax-get-property folder 'Self)
            path (vlax-get-property item  'Path))
      ;; Limpiar objeto COM
      (vlax-release-object item)
      (vlax-release-object folder)
      (vlax-release-object shell)
      path
    )
    (progn
      (vlax-release-object shell)
      nil
    )
  )
)


;; Capas nuevas: Proyecto_Diseno_Semanal_MM-AA, con sufijo _Obra opcional.
;; Se conserva Proy_Diseno_Semanal_MM-AA como alias. AA pertenece a 2000-2099.
(defun stl:weekly-prefix (layer / upper found prefix)
  (setq upper (strcase layer))
  (foreach prefix '("PROYECTO_DISENO_SEMANAL" "PROY_DISENO_SEMANAL")
    (if (or (= upper prefix) (= (substr upper 1 (1+ (strlen prefix))) (strcat prefix "_")))
      (setq found prefix)))
  found)

;; (dated "AAAA-MM"), (legacy) o (invalid "causa").
(defun stl:weekly-period-info (layer / prefix suffix size month)
  (setq prefix (stl:weekly-prefix layer)
        suffix (if (> (strlen layer) (strlen prefix)) (substr layer (+ 2 (strlen prefix))) "")
        size (strlen suffix))
  (cond
    ((and (>= size 5) (wcmatch (substr suffix 1 5) "##-##")
          (or (= size 5) (= (substr suffix 6 1) "_"))
          (>= (setq month (atoi (substr suffix 1 2))) 1) (<= month 12))
      (list "dated" (strcat "20" (substr suffix 4 2) "-" (substr suffix 1 2))))
    ((and (= prefix "PROY_DISENO_SEMANAL")
          (or (= size 0) (not (wcmatch (substr suffix 1 1) "#"))))
      (list "legacy"))
    (T (list "invalid" "Periodo de layer invalido: usa Proyecto_Diseno_Semanal_MM-AA (ejemplo 12-26), con mes de 01 a 12 y ano de dos cifras."))))

(defun stl:design-layer-p (layer prefix)
  (if (= prefix "PROY_DISENO_SEMANAL") (stl:weekly-prefix layer)
    (or (= (strcase layer) prefix) (= (substr (strcase layer) 1 (1+ (strlen prefix))) (strcat prefix "_")))))

;; Devuelve (numero-de-errores registro...). No cambia direccion ni layers.
(defun stl:plan-data () (stl:design-data "PROY_DISENO_SEMANAL"))
(defun stl:project-data () (stl:design-data "PROY_DISENO_GENERAL"))
(defun stl:design-error (entity layer handle name reasons / reason)
  (if (null stl:*design-errors*) (setq stl:*design-errors* (ssadd)))
  (ssadd entity stl:*design-errors*)
  (princ (strcat "\nDiseno invalido [" layer "] handle " handle
    (if (and (eq (type name) 'STR) (/= (vl-string-trim " " name) "")) (strcat " - " name) "") ":"))
  (foreach reason reasons (princ (strcat "\n  - " reason)))
)

(defun stl:design-data (prefix / selection index entity data layer handle flags entityType xd pair tag name width height dip widthTag heightTag widthValue heightValue points pointResult records errors names key textIndex kind category reasons duplicate weekly periodInfo period hasDated hasLegacy record)
  ;; Include other curve types so a 2D polyline or LINE is diagnosed, not ignored.
  (setq selection (ssget "_X" '((0 . "POLYLINE,LWPOLYLINE,LINE,SPLINE,ARC,CIRCLE,ELLIPSE"))) index 0 errors 0 weekly (= prefix "PROY_DISENO_SEMANAL"))
  (if selection (repeat (sslength selection)
    (setq entity (ssname selection index) index (1+ index) data (entget entity)
          layer (cdr (assoc 8 data)) handle (cdr (assoc 5 data)) entityType (cdr (assoc 0 data))
          flags (cond ((cdr (assoc 70 data))) (T 0)))
    (if (stl:design-layer-p layer prefix)
      (progn
        (setq xd (cdadr (assoc -3 (entget entity '("LINE_XDATA_FIJOS")))))
        (setq tag nil name nil width nil height nil dip nil points nil textIndex -1 kind "" category ""
              widthTag nil heightTag nil widthValue nil heightValue nil reasons nil duplicate nil period nil)
        (if weekly
          (progn
            (setq periodInfo (stl:weekly-period-info layer))
            (cond
              ((= (car periodInfo) "dated") (setq period (cadr periodInfo) hasDated T))
              ((= (car periodInfo) "legacy") (setq hasLegacy T))
              (T (setq reasons (list (cadr periodInfo)))))))
        (foreach pair xd
          (cond
            ((= (car pair) 1000)
              (setq textIndex (1+ textIndex))
              (cond ((= textIndex 0) (setq name (cdr pair))) ((= textIndex 1) (setq kind (cdr pair))) ((= textIndex 2) (setq category (cdr pair)))))
            ((= (car pair) 1070)
              (setq tag (cdr pair))
              (cond ((equal tag 3) (setq widthTag T)) ((equal tag 4) (setq heightTag T))))
            ((= (car pair) 1040)
              (cond ((equal tag 3) (setq width (cdr pair) widthValue T)) ((equal tag 4) (setq height (cdr pair) heightValue T)) ((equal tag 6) (setq dip (cdr pair)))))))
        (setq kind (strcase kind))
        (if (= kind "TU") (setq kind "CR"))
        (if (member kind '("CR" "BL"))
          (cond
            ((not (numberp dip)) (setq reasons (append reasons (list "Falta el ECHADO en el campo 6 de LINE_XDATA_FIJOS para CR/BL."))))
            ((> (abs dip) 90.0) (setq reasons (append reasons (list "ECHADO fuera de rango: debe estar entre -90 y 90 grados (+der/-izq)."))))))
        (setq key (if (eq (type name) 'STR) (strcase (vl-string-trim " \t\r\n" name)) ""))
        (if (and weekly period (/= key "")) (setq key (strcat period "|" key)))
        (cond
          ((= entityType "LWPOLYLINE")
            (setq reasons (append reasons (list "Es una polilinea ligera 2D (LWPOLYLINE), no una 3DPOLY."))))
          ((/= entityType "POLYLINE")
            (setq reasons (append reasons (list (strcat "Tipo de objeto " entityType ": se requiere una polilinea 3D (3DPOLY).")))))
          ((/= 0 (logand flags 80))
            (setq reasons (append reasons (list "Es una malla poligonal o polyface, no una polilinea 3D de diseno."))))
          ((= 0 (logand flags 8))
            (setq reasons (append reasons (list "Es una POLYLINE 2D: no tiene activado el indicador de polilinea 3D.")))))
        (if (and (member entityType '("POLYLINE" "LWPOLYLINE")) (/= 0 (logand flags 1)))
          (setq reasons (append reasons (list "La polilinea esta cerrada. El diseno debe ser una 3DPOLY abierta."))))
        (if (null xd)
          (setq reasons (append reasons (list "No tiene Xdata de la aplicacion LINE_XDATA_FIJOS. Asigna los datos a esta entidad.")))
          (progn
            (if (= key "") (setq reasons (append reasons (list "Falta el nombre de la obra: el primer texto del Xdata esta ausente o vacio."))))
            (cond
              ((not widthTag) (setq reasons (append reasons (list "Falta el campo 3 (ANCHO) en LINE_XDATA_FIJOS."))))
              ((not widthValue) (setq reasons (append reasons (list "El campo 3 (ANCHO) existe, pero no tiene un valor real con codigo DXF 1040."))))
              ((not (numberp width)) (setq reasons (append reasons (list "El ANCHO no es un numero."))))
              ((<= width 0.0) (setq reasons (append reasons (list (strcat "ANCHO = " (vl-princ-to-string width) "; debe ser mayor que cero."))))))
            (cond
              ((not heightTag) (setq reasons (append reasons (list "Falta el campo 4 (ALTO) en LINE_XDATA_FIJOS."))))
              ((not heightValue) (setq reasons (append reasons (list "El campo 4 (ALTO) existe, pero no tiene un valor real con codigo DXF 1040."))))
              ((not (numberp height)) (setq reasons (append reasons (list "El ALTO no es un numero."))))
              ((<= height 0.0) (setq reasons (append reasons (list (strcat "ALTO = " (vl-princ-to-string height) "; debe ser mayor que cero."))))))))
        (if (/= key "")
          (if (setq duplicate (cdr (assoc key names)))
            (setq reasons (append reasons (list (strcat "Nombre de obra duplicado: " name ". Ya aparece en la entidad con handle " duplicate "."))))
            (setq names (cons (cons key handle) names))))
        (if (and (= entityType "POLYLINE") (= 8 (logand flags 89)))
          (progn
            (setq pointResult (vl-catch-all-apply 'stl:contour-points (list entity)))
            (if (vl-catch-all-error-p pointResult)
              (setq reasons (append reasons (list (strcat "No se pudieron leer los vertices: " (vl-catch-all-error-message pointResult)))))
              (progn
                (setq points pointResult)
                (cond
                  ((< (length points) 2)
                    (setq reasons (append reasons (list (strcat "Solo se encontraron " (itoa (length points)) " vertices; se requieren al menos dos.")))))
                  ((not (vl-every '(lambda (point) (and (listp point) (= (length point) 3) (vl-every 'numberp point))) points))
                    (setq reasons (append reasons (list "Hay vertices con coordenadas X/Y/Z ausentes o no numericas."))))
                  ((vl-every '(lambda (point) (equal point (car points) 1e-8)) (cdr points))
                    (setq reasons (append reasons (list "Todos los vertices coinciden: la linea tiene longitud cero."))))
                  ((and (> (length points) 2) (equal (car points) (last points) 1e-8))
                    (setq reasons (append reasons (list "El primer y ultimo vertice coinciden: el trazado se cierra aunque su propiedad Cerrada indique No.")))))))))
        (if reasons
          (progn (setq errors (1+ errors)) (stl:design-error entity layer handle name reasons))
          (setq records (cons (list entity name width height points kind category dip period) records)))))))
  ;; No asignar el mes actual ni mezclar lineas antiguas con meses explicitos.
  (if (and weekly hasDated hasLegacy)
    (foreach record records
      (if (null (nth 8 record))
        (progn
          (setq errors (1+ errors) data (entget (car record)))
          (stl:design-error (car record) (cdr (assoc 8 data)) (cdr (assoc 5 data)) (cadr record)
            (list "Esta linea no indica mes, pero hay otros meses fechados en el dibujo. Renombra su layer a Proyecto_Diseno_Semanal_MM-AA para no mezclar periodos."))))))
  (if (> errors 0)
    (princ (strcat "\nValidacion: " (itoa (length records)) " disenos correctos y " (itoa errors)
      " invalidos. EXPORTERRORES selecciona las entidades con error.")))
  (cons errors (reverse records))
)

(defun c:EXPORTERRORES (/ selection index entity)
  (setq selection (ssadd) index 0)
  (if stl:*design-errors* (repeat (sslength stl:*design-errors*)
    (setq entity (ssname stl:*design-errors* index) index (1+ index))
    (if (entget entity) (ssadd entity selection))))
  (if (> (sslength selection) 0)
    (progn (sssetfirst nil selection) (princ (strcat "\nSeleccionadas " (itoa (sslength selection)) " entidades del ultimo intento de exportacion.")))
    (princ "\nNo hay entidades con error en el ultimo intento de exportacion de este dibujo."))
  (princ)
)
(defun stl:plan-lines (stream records / record entity first-line first-point point)
  (write-line "[" stream)
  (setq first-line T)
  (foreach record records
    (setq entity (car record))
    (if (not first-line) (write-line "," stream))
    (setq first-line nil first-point T)
    (write-line (strcat "{\"id\":" (stl:json-string (cdr (assoc 5 (entget entity))))
      ",\"nombre\":" (stl:json-string (cadr record))
      ",\"tipo\":" (stl:json-string (nth 5 record))
      ",\"categoria\":" (stl:json-string (nth 6 record))
      (if (member (nth 5 record) '("CR" "BL")) (strcat ",\"echado\":" (stl:coordinate (nth 7 record))) "")
      ",\"layer\":" (stl:json-string (cdr (assoc 8 (entget entity))))
      ",\"ancho\":" (stl:coordinate (nth 2 record)) ",\"alto\":" (stl:coordinate (nth 3 record))
      ",\"cerrada\":false,\"vertices\":[") stream)
    (foreach point (nth 4 record)
      (if (not first-point) (write-line "," stream))
      (setq first-point nil)
      (write-line (strcat "[" (stl:coordinate (car point)) "," (stl:coordinate (cadr point)) "," (stl:coordinate (caddr point)) "]") stream))
    (write-line "]}" stream))
  (write-line "]" stream)
)
(defun stl:plan-content (stream records / record periods pair first-period)
  (foreach record records
    (if (nth 8 record) (setq periods (stl:push-assoc periods (nth 8 record) record))))
  (if periods
    (progn
      (setq periods (vl-sort periods '(lambda (a b) (< (car a) (car b)))) first-period T)
      (write-line "{\"format\":\"MineCAD.DesignPeriods\",\"version\":2,\"coordenadas\":\"WCS\",\"unidades\":\"m\",\"meses\":{" stream)
      (foreach pair periods
        (if (not first-period) (write-line "," stream))
        (setq first-period nil)
        (write-line (strcat (stl:json-string (car pair)) ":{\"lineas\":") stream)
        (stl:plan-lines stream (cdr pair))
        (write-line "}" stream)
        (princ (strcat "\n  " (car pair) ": " (itoa (length (cdr pair))) " lineas.")))
      (write-line "}}" stream))
    (progn
      (write-line "{\"version\":1,\"coordenadas\":\"WCS\",\"unidades\":\"m\",\"lineas\":" stream)
      (stl:plan-lines stream records)
      (write-line "}" stream)))
  (princ (strcat "\nDisenos exportados: " (itoa (length records)) " lineas."))
)
;; Exporta solo disenos. No reemplaza un JSON valido por un plan vacio.
(defun c:EXPORTPLAN (/ directory data)
  (setq stl:*design-errors* (ssadd))
  (setq directory (stl:browse-for-folder "Carpeta de la mina para Proy_Diseno_Semanal.json"))
  (if directory
    (progn
      (setq data (stl:plan-data))
      (cond
        ((> (car data) 0)
          (princ "\nCorrige las lineas invalidas; se conserva el JSON anterior."))
        ((null (cdr data))
          (princ "\nNo se detectaron 3DPOLY en layers Proyecto_Diseno_Semanal_MM-AA ni en los layers Proy_Diseno_Semanal compatibles. No se escribio ningun JSON.")
          (princ "\nComprueba el nombre del layer y que las lineas esten en este dibujo, no solo en una referencia externa."))
        (T (stl:write-plan (cdr data) (strcat directory "\\Proy_Diseno_Semanal.json"))))))
  (princ)
)

(defun stl:write-plan (table path / temporary stream result old-dimzin backup)
  (setq temporary (vl-filename-mktemp "minecad-plan-" (vl-filename-directory path) ".json")
        stream (open temporary "w")
        old-dimzin (getvar "DIMZIN"))
  (if stream
    (progn
      (setvar "DIMZIN" 0)
      (setq result (vl-catch-all-apply 'stl:plan-content (list stream table)))
      (close stream)
      (setvar "DIMZIN" old-dimzin)
      (if (vl-catch-all-error-p result)
        (progn (vl-file-delete temporary)
          (princ (strcat "\nNo se exporto " (vl-filename-base path) ": " (vl-catch-all-error-message result))) nil)
        (progn
          (if (findfile path)
            (progn
              (setq backup (vl-filename-mktemp "minecad-plan-backup-" (vl-filename-directory path) ".json"))
              (if (findfile backup) (vl-file-delete backup))
              (if (not (vl-file-rename path backup))
                (progn (vl-file-delete temporary) (setq temporary nil)))))
          (if (and temporary (vl-file-rename temporary path))
            (progn (if backup (vl-file-delete backup)) T)
            (progn
              (if backup (vl-file-rename backup path))
              (if temporary (vl-file-delete temporary))
              (princ (strcat "\nNo se pudo reemplazar " path ".")) nil)))))
    (progn (princ (strcat "\nNo se pudo crear el archivo temporal de exportacion en: " (vl-filename-directory path) ". Comprueba que la carpeta permita escribir archivos.")) nil))
)



;; Proyectos completos: conservar el inicio original y la longitud completa.
(defun c:EXPORTPROY (/ directory data path)
  (setq stl:*design-errors* (ssadd))
  (setq directory (stl:browse-for-folder "Carpeta de la mina para Proy_Diseno_General.json"))
  (if directory
    (progn
      (setq data (stl:project-data) path (strcat directory "\\Proy_Diseno_General.json"))
      (cond
        ((> (car data) 0) (princ "\nCorrige los disenos invalidos; se conserva el JSON anterior."))
        ((null (cdr data)) (princ "\nNo hay 3DPOLY en layers Proy_Diseno_General o Proy_Diseno_General_*. No se escribio un JSON vacio."))
        (T (if (stl:write-plan (cdr data) path) (princ (strcat "\nProyectos completos: " path)))))))
  (princ)
)

;; Nombres explicitos; los comandos anteriores siguen disponibles como alias.
(defun c:EXPORTGENERAL () (c:EXPORTPROY))
(defun c:EXPORTSEMANAL () (c:EXPORTPLAN))
