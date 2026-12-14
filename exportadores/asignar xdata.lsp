(vl-load-com)

(defun LXF-DIST3D (p1 p2 / dx dy dz)
  (setq dx (- (car p2)   (car p1))
        dy (- (cadr p2)  (cadr p1))
        dz (- (if (caddr p2) (caddr p2) 0.0)
              (if (caddr p1) (caddr p1) 0.0)))
  (sqrt (+ (* dx dx) (* dy dy) (* dz dz)))
)

(defun LXF-PT3D (p / z)
  (setq z (if (caddr p) (caddr p) 0.0))
  (list (car p) (cadr p) z)
)

(defun LXF-VERTICES (ename / edata tipo pts sub elev p)
  (setq pts (LXF-VERTICES-CURVA ename))
  (if (null pts)
    (progn
      (setq edata (entget ename)
            tipo  (cdr (assoc 0 edata))
            pts   '())
      (cond
        ((= tipo "LINE")
         (setq pts (list (LXF-PT3D (cdr (assoc 10 edata)))
                         (LXF-PT3D (cdr (assoc 11 edata))))))
        ((= tipo "LWPOLYLINE")
         (setq elev (cdr (assoc 38 edata)))
         (if (null elev) (setq elev 0.0))
         (foreach par edata
           (if (= (car par) 10)
             (progn
               (setq p (cdr par))
               (setq pts (append pts (list (trans (list (car p) (cadr p) elev) ename 0)))))
           )
         ))
        ((= tipo "POLYLINE")
         (setq sub (entnext ename))
         (while (and sub (/= (cdr (assoc 0 (entget sub))) "SEQEND"))
           (if (= (cdr (assoc 0 (entget sub))) "VERTEX")
             (setq pts (append pts (list (LXF-PT3D (cdr (assoc 10 (entget sub)))))))
           )
           (setq sub (entnext sub))
         ))
      )
    )
  )
  pts
)

(defun LXF-VERTICES-CURVA (ename / obj sp ep p pts)
  (setq obj (vlax-ename->vla-object ename)
        pts '())
  (setq sp (vl-catch-all-apply 'vlax-curve-getStartParam (list ename)))
  (setq ep (vl-catch-all-apply 'vlax-curve-getEndParam   (list ename)))
  (if (or (vl-catch-all-error-p sp) (vl-catch-all-error-p ep))
    nil
    (progn
      (setq p sp)
      (while (<= p ep)
        (setq pts (append pts (list (LXF-PT3D (vlax-curve-getPointAtParam ename p)))))
        (setq p (1+ p))
      )
      (if (< (abs (- (1- p) ep)) 1e-8)
        pts
        (append pts (list (LXF-PT3D (vlax-curve-getPointAtParam ename ep)))))
    )
  )
)

(defun LXF-PT-JSON (p)
  (strcat "[" (rtos (car p) 2 3) ","
              (rtos (cadr p) 2 3) ","
              (rtos (if (caddr p) (caddr p) 0.0) 2 3) "]")
)

(defun LXF-VERTICES-JSON (pts / s sep)
  (setq s "[" sep "")
  (foreach p pts
    (setq s   (strcat s sep (LXF-PT-JSON p))
          sep ",")
  )
  (strcat s "]")
)

(defun LXF-ESTACIONES-JSON (pts / s sep acc prev p)
  (setq s "[" sep "" acc 0.0 prev nil)
  (foreach p pts
    (if prev (setq acc (+ acc (LXF-DIST3D prev p))))
    (setq s    (strcat s sep (rtos acc 2 3))
          sep  ","
          prev p)
  )
  (strcat s "]")
)

(defun LXF-LINEA-DISENO-JSON (ename / pts)
  (setq pts (LXF-VERTICES ename))
  (strcat
    "    \"vertices\": "   (LXF-VERTICES-JSON pts)   ",\n"
    "    \"estaciones\": " (LXF-ESTACIONES-JSON pts)
  )
)

;;; ─────────────────────────────────────────────────────────
;;;  UTILIDADES INTERNAS
;;; ─────────────────────────────────────────────────────────

(defun LXF-LONGITUD (ename / obj len edata tipo p1 p2 dx dy dz pts i sub)
  (setq obj (vlax-ename->vla-object ename))
  (setq len
    (vl-catch-all-apply
      (function (lambda () (vla-get-Length obj)))
    )
  )
  (if (and len (not (vl-catch-all-error-p len)) (numberp len))
    len
    (progn
      (setq edata (entget ename)
            tipo  (cdr (assoc 0 edata)))
      (cond
        ((= tipo "LINE")
         (setq p1 (cdr (assoc 10 edata))
               p2 (cdr (assoc 11 edata))
               dx (- (car p2)   (car p1))
               dy (- (cadr p2)  (cadr p1))
               dz (- (caddr p2) (caddr p1)))
         (sqrt (+ (* dx dx) (* dy dy) (* dz dz)))
        )
        ((= tipo "LWPOLYLINE")
         (setq pts '())
         (foreach par edata
           (if (= (car par) 10) (setq pts (append pts (list (cdr par)))))
         )
         (setq len 0.0 i 0)
         (while (< (1+ i) (length pts))
           (setq p1  (nth i pts)
                 p2  (nth (1+ i) pts)
                 dx  (- (car p2)  (car p1))
                 dy  (- (cadr p2) (cadr p1))
                 dz  (if (caddr p2) (- (caddr p2) (caddr p1)) 0.0)
                 len (+ len (sqrt (+ (* dx dx) (* dy dy) (* dz dz))))
                 i   (1+ i))
         )
         len
        )
        ((= tipo "POLYLINE")
         (setq len 0.0 pts '() sub (entnext ename))
         (while (and sub (/= (cdr (assoc 0 (entget sub))) "SEQEND"))
           (setq pts (append pts (list (cdr (assoc 10 (entget sub)))))
                 sub (entnext sub))
         )
         (setq i 0)
         (while (< (1+ i) (length pts))
           (setq p1  (nth i pts)
                 p2  (nth (1+ i) pts)
                 dx  (- (car p2)   (car p1))
                 dy  (- (cadr p2)  (cadr p1))
                 dz  (- (caddr p2) (caddr p1))
                 len (+ len (sqrt (+ (* dx dx) (* dy dy) (* dz dz))))
                 i   (1+ i))
         )
         len
        )
        (T 0.0)
      )
    )
  )
)

;;; Lee un campo de texto de LINE_XDATA_FIJOS por posición ordinal
(defun LXF-CAMPO (ename pos / xd pars cnt val)
  (setq xd  (assoc -3 (entget ename '("LINE_XDATA_FIJOS")))
        val "")
  (if xd
    (progn
      (setq pars (cdadr xd)
            cnt  -1)
      (foreach p pars
        (if (= (car p) 1000)
          (progn
            (setq cnt (1+ cnt))
            (if (= cnt pos) (setq val (cdr p)))
          )
        )
      )
    )
  )
  val
)

;;; Lee un campo numérico de LINE_XDATA_FIJOS
(defun LXF-NUMCAMPO (ename tag / xd pars prev val)
  (setq xd  (assoc -3 (entget ename '("LINE_XDATA_FIJOS")))
        val 0.0)
  (if xd
    (progn
      (setq pars (cdadr xd)
            prev nil)
      (foreach p pars
        (cond
          ((= (car p) 1070) (setq prev (cdr p)))
          ((and (= (car p) 1040) (= prev tag)) (setq val (cdr p) prev nil))
          (T (setq prev nil))
        )
      )
    )
  )
  val
)

;;; ─────────────────────────────────────────────────────────
;;;  COMANDO: LXF-EXPORT
;;;  Extrae geometria+xdata de las lineas seleccionadas y abre la
;;;  paleta del planificador (PALPLANIFICADOR). Guarda una copia
;;;  permanente de minecad_obrasdata.json junto al DWG y renueva una
;;;  copia puente en %TEMP%, que la paleta C# lee e inyecta como
;;;  window.OBRAS_MINA_DATA via postMessage.
;;; ─────────────────────────────────────────────────────────
(defun C:LXF-EXPORT
  (/ ss i ename nombreObra tipoObra categoria ancho alto tasa longitud uid
     jsonPath puentePath donePath copiaOk fout sep oldOsnap)

  (error-handler)

  (setq ss (ssget "X" (list (list -3 (list "LINE_XDATA_FIJOS")))))
  (if (null ss) (progn (princ "\nNo hay líneas con LINE_XDATA_FIJOS.") (exit)))

  (setq oldOsnap (getvar "OSMODE"))
  (setvar "OSMODE" 0)

  ;;; El archivo permanente debe quedar junto a un DWG ya guardado.
  (if (= 0 (getvar "DWGTITLED"))
    (progn
      (princ "\nERROR: Guarda primero el dibujo para definir la carpeta del proyecto.")
      (setvar "OSMODE" oldOsnap)
      (exit)
    )
  )

  (setq jsonPath   (strcat (getvar "DWGPREFIX") "minecad_obrasdata.json")
        puentePath (strcat (getenv "TEMP") "\\minecad_obrasdata.json")
        donePath   (strcat puentePath ".done"))

  ;;; Escribir primero la copia permanente en la carpeta del dibujo.
  (setq fout (open jsonPath "w"))
  (if (null fout)
    (progn
      (princ (strcat "\nERROR: No se pudo crear " jsonPath))
      (setvar "OSMODE" oldOsnap)
      (exit)
    )
  )

  (write-line "[" fout)
  (setq i 0 sep "")
  (while (< i (sslength ss))
    (setq ename      (ssname ss i)
          nombreObra (LXF-CAMPO ename 0)
          tipoObra   (LXF-CAMPO ename 1)
          categoria  (LXF-CAMPO ename 2)
          ancho      (LXF-NUMCAMPO ename 3)
          alto       (LXF-NUMCAMPO ename 4)
          tasa       (LXF-NUMCAMPO ename 5)
          longitud   (LXF-LONGITUD ename)
          uid        (strcat "LX" (cdr (assoc 5 (entget ename)))))
    (if (= tipoObra "TU") (setq tipoObra "CR"))
    ;;; No inventar una sección 4x4: el planificador necesita distinguir
    ;;; dimensiones reales de XData y datos faltantes para el tonelaje.
    (if (null ancho) (setq ancho 0.0))
    (if (null alto)  (setq alto  0.0))
    (if (or (null tasa)  (= tasa   0.0)) (setq tasa  1.5))
    (write-line
      (strcat sep "  {\n"
        "    \"id\": \""        uid        "\",\n"
        "    \"nombre\": \""    nombreObra "\",\n"
        "    \"tipo\": \""      tipoObra   "\",\n"
        "    \"categoria\": \"" categoria  "\",\n"
        "    \"longitud\": "    (rtos longitud 2 3) ",\n"
        "    \"tasa\": "        (rtos tasa    2 3)  ",\n"
        "    \"ancho\": "       (rtos ancho   2 3)  ",\n"
        "    \"alto\": "        (rtos alto    2 3)  ",\n"
        (if (member tipoObra '("CR" "BL")) (strcat "    \"echado\": " (rtos (LXF-NUMCAMPO ename 6) 2 3) ",\n") "")
        (LXF-LINEA-DISENO-JSON ename) "\n"
        "  }")
      fout)
    (setq sep "," i (1+ i))
  )
  (write-line "]" fout)
  (close fout)

  ;;; Renovar el puente temporal que consume la paleta C#. Se eliminan
  ;;; primero los archivos anteriores para impedir lecturas de cache.
  (if (findfile donePath)   (vl-file-delete donePath))
  (if (findfile puentePath) (vl-file-delete puentePath))
  (setq copiaOk (vl-file-copy jsonPath puentePath))

  (if copiaOk
    (progn
      ;;; La señal se crea al final, cuando la copia ya está completa.
      (setq fout (open donePath "w"))
      (if fout
        (progn (write-line "ok" fout) (close fout))
      )
    )
    (princ "\nADVERTENCIA: No se pudo actualizar el puente temporal; usa Cargar JSON.")
  )

  (princ (strcat "\n✓ " (itoa (sslength ss)) " obras extraidas."))
  (princ (strcat "\nJSON guardado en: " jsonPath))

  ;;; ── Abrir la paleta del planificador (comando .NET) ───────────────
  (command "_PALPLANIFICADOR")

  (setvar "OSMODE" oldOsnap)
  (princ)
)

;;; ─────────────────────────────────────────────────────────
;;;  COMANDO: Linea_proyecto
;;;  Asigna LINE_XDATA_FIJOS a una 3DPolyline
;;; ─────────────────────────────────────────────────────────
(defun c:Linea_proyecto
  (/ sel ename regappName acad doc regapps
     nombreObra tipoObra categoria ancho alto densidad tasa
     olddata bloque-3 otras-regapps nuevo-bloque
     oldOsnap)
  (if (not (licencia-ok-p))
    (progn
      (princ "\nLicencia inválida")
      (princ)
      (exit)
    )
  )

  (setq oldOsnap (getvar "OSMODE"))
  (setvar "OSMODE" 0)

  (setq regappName "LINE_XDATA_FIJOS")
  (setq acad    (vlax-get-acad-object)
        doc     (vla-get-ActiveDocument acad)
        regapps (vla-get-RegisteredApplications doc))

  (if (not (tblsearch "APPID" regappName))
    (vla-Add regapps regappName)
  )

  (setq sel (entsel "\nSelecciona una 3DPOLYLINE: "))
  (if sel
    (progn
      (setq ename (car sel))
      (if (= (cdr (assoc 0 (entget ename))) "POLYLINE")
        (progn
          (setq nombreObra (getstring T "\nNombre de la obra: "))
          (initget "R CRA CRO CP F CF CR BL")
          (setq tipoObra  (getkword "\nTipo de Obra [R/CRA/CRO/CP/F/CF/CR/BL]: "))
          (initget "D P T")
          (setq categoria (getkword "\nCategoria [D/P/T]: "))
          (setq ancho     (getreal  "\nAncho (m): "))
          (setq alto      (getreal  "\nAlto / Diámetro (m): "))
          (setq tasa      (getreal  "\nTasa de avance (m/día): "))
          (if (member tipoObra '("CR" "BL"))
            (setq densidad (getreal "\nÁngulo de echado (grados, +der/-izq): "))
            (setq densidad (getreal "\nDensidad: "))
          )

          (setq olddata      (entget ename '("*"))
                bloque-3     (assoc -3 olddata)
                otras-regapps
                  (if bloque-3
                    (vl-remove-if '(lambda (r) (= (car r) regappName)) (cdr bloque-3))
                    nil
                  )
                nuevo-bloque
                  (list regappName
                    (cons 1000 nombreObra)
                    (cons 1000 tipoObra)
                    (cons 1000 categoria)
                    (cons 1070 3) (cons 1040 ancho)
                    (cons 1070 4) (cons 1040 alto)
                    (cons 1070 5) (cons 1040 tasa)
                    (cons 1070 6) (cons 1040 densidad)
                  ))

          (entmod
            (append
              (vl-remove-if '(lambda (x) (= (car x) -3)) olddata)
              (list (cons -3 (append otras-regapps (list nuevo-bloque))))
            )
          )
          (entupd ename)
          (princ "\nXData asignados correctamente.")
        )
        (princ "\nEntidad no válida (se esperaba POLYLINE/3DPOLYLINE).")
      )
    )
    (princ "\nNo se seleccionó entidad.")
  )
  (setvar "OSMODE" oldOsnap)
  (princ)
)

;;; ─────────────────────────────────────────────────────────
;;;  COMANDO: LXF-INFO
;;;  Muestra los xdata de una entidad seleccionada
;;; ─────────────────────────────────────────────────────────
(defun C:LXF-INFO (/ sel ename uid longitud)
  (setq sel (entsel "\nSelecciona la línea: "))
  (if sel
    (progn
      (setq ename    (car sel)
            uid      (strcat "LX" (cdr (assoc 5 (entget ename))))
            longitud (LXF-LONGITUD ename))
      (princ "\n--- LINE_XDATA_FIJOS ---")
      (princ (strcat "\n  ID       : " uid))
      (princ (strcat "\n  Nombre   : " (LXF-CAMPO ename 0)))
      (princ (strcat "\n  Tipo     : " (LXF-CAMPO ename 1)))
      (princ (strcat "\n  Categoría: " (LXF-CAMPO ename 2)))
      (princ (strcat "\n  Ancho    : " (rtos (LXF-NUMCAMPO ename 3) 2 2) " m"))
      (princ (strcat "\n  Alto     : " (rtos (LXF-NUMCAMPO ename 4) 2 2) " m"))
      (princ (strcat "\n  Longitud : " (rtos longitud 2 2) " m"))
      (princ (strcat "\n  Tasa     : " (rtos (LXF-NUMCAMPO ename 5) 2 2) " m/d"))
    )
    (princ "\nNo se seleccionó entidad.")
  )
  (princ)
)

;;; ─────────────────────────────────────────────────────────
;;;  Capturar carpeta del LISP al momento de carga
;;; ─────────────────────────────────────────────────────────
(setq *LXF-DIR*
  (cond
    ((and (getvar "LISPSOURCEPREFIX")
          (> (strlen (getvar "LISPSOURCEPREFIX")) 0))
     (getvar "LISPSOURCEPREFIX"))
    ((findfile "asignar xdata.lsp")
     (vl-filename-directory (findfile "asignar xdata.lsp")))
    (T (getvar "DWGPREFIX"))
  )
)
(if (and *LXF-DIR*
         (> (strlen *LXF-DIR*) 0)
         (/= (substr *LXF-DIR* (strlen *LXF-DIR*)) "\\"))
  (setq *LXF-DIR* (strcat *LXF-DIR* "\\"))
)

;;; ─────────────────────────────────────────────────────────
;;;  Mensaje de carga
;;; ─────────────────────────────────────────────────────────
(princ "\n╔══════════════════════════════════════════════════╗")
(princ "\n║  ASIGNAR XDATA — Cargado                         ║")
(princ "\n╠══════════════════════════════════════════════════╣")
(princ "\n║  Linea_proyecto  → Asignar xdata a 3DPolyline    ║")
(princ "\n║  LXF-EXPORT      → Exportar JSON + abrir HTML    ║")
(princ "\n║  LXF-INFO        → Ver datos de una línea        ║")
(princ "\n╚══════════════════════════════════════════════════╝")
(princ)
