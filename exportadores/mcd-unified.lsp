;; Complete package: abort on any invalid geometry/design; preserve last export.
(defun mcd:write-package (fd meshes general weekly / index en ed result color good started mcd$why mcd$nonplanar)
  (setq index 0 good 0 started (getvar "MILLISECS"))
  (princ (strcat "{\"format\":\"MineCAD.Mesh\",\"version\":1,\"coordinateSystem\":\"WCS\",\"vertexEncoding\":\"relativeXYZ\",\"decimalPlaces\":8,\"insunits\":" (itoa (getvar "INSUNITS")) ",\"objects\":[") fd)
  (repeat (sslength meshes)
    (setq en (ssname meshes (if (> index 32767) (float index) index)) index (1+ index)
          ed (mcd:meta en) mcd$why nil mcd$nonplanar 0
          result (vl-catch-all-apply 'mcd:extract (list en)))
    (if (mcd:cancelled-p result) (error "Exportacion cancelada."))
    (cond
      ((or (vl-catch-all-error-p result) (null result))
        (stl:design-error en (cdr (assoc 8 ed)) (cdr (assoc 5 ed)) ""
          (list (if (vl-catch-all-error-p result) (vl-catch-all-error-message result) (if mcd$why mcd$why "MESH invalida.")))))
      (T
        (setq color (vl-catch-all-apply 'mcd:color (list en ed)))
        (if (vl-catch-all-error-p color)
          (stl:design-error en (cdr (assoc 8 ed)) (cdr (assoc 5 ed)) "" (list (strcat "No se pudo resolver el color: " (vl-catch-all-error-message color))))
          (progn
            (if (> good 0) (princ "," fd))
            (mcd:writeobj fd ed "MESH" color result 0)
            (setq good (1+ good))
            (princ (strcat "\nMESH " (cdr (assoc 5 ed)) " [" (cdr (assoc 8 ed)) "] OK")))))))
  (princ "],\"designs\":{\"version\":1,\"general\":" fd)
  (stl:plan-content fd general)
  (princ ",\"weekly\":" fd)
  (stl:plan-content fd weekly)
  (princ (strcat "},\"metrics\":{\"meshes\":" (itoa good) ",\"generalLines\":" (itoa (length general)) ",\"weeklyLines\":" (itoa (length weekly)) ",\"elapsedMs\":" (itoa (mcd:ms started)) "}}") fd)
  (= (sslength stl:*design-errors*) 0))

(defun mcd:save-package (path / meshes solids general weekly index en tmp fd result backup saved)
  (setq stl:*design-errors* (ssadd)
        meshes (ssget "_X" '((0 . "MESH") (410 . "Model")))
        solids (ssget "_X" '((0 . "3DSOLID") (410 . "Model")))
        general (stl:project-data) weekly (stl:plan-data) index 0)
  (if solids (repeat (sslength solids)
    (setq en (ssname solids index) index (1+ index))
    (stl:design-error en (cdr (assoc 8 (entget en))) (cdr (assoc 5 (entget en))) ""
      (list "Este solido 3D aun no es MESH. Conviertelo a MESH antes de exportar."))))
  (cond
    ((not meshes) (princ "\nNo hay entidades MESH en espacio modelo. No se reemplazo el archivo."))
    ((> (sslength stl:*design-errors*) 0) (princ "\nHay entidades invalidas. MCDJSONERRORES las selecciona. Se conserva el JSON anterior."))
    (T
      (setq tmp (vl-filename-mktemp "minecad-unificado-" (vl-filename-directory path) ".json")
            fd (open tmp "w" "utf8"))
      (if (not fd) (princ "\nNo se pudo crear el archivo temporal.")
        (progn
          (setq result (vl-catch-all-apply 'mcd:write-package (list fd meshes (cdr general) (cdr weekly))))
          (close fd) (setq fd nil)
          (cond
            ((or (vl-catch-all-error-p result) (not result))
              (if (vl-catch-all-error-p result) (princ (strcat "\nError: " (vl-catch-all-error-message result))))
              (princ "\nExportacion incompleta: se conserva el archivo anterior. MCDJSONERRORES selecciona los objetos invalidos."))
            (T
              (if (findfile path)
                (progn
                  (setq backup (vl-filename-mktemp "minecad-anterior-" (vl-filename-directory path) ".json"))
                  (if (findfile backup) (vl-file-delete backup))
                  (if (not (vl-file-rename path backup)) (setq result nil))))
              (if (and result (vl-file-rename tmp path))
                (progn (setq tmp nil saved T) (if backup (vl-file-delete backup))
                  (princ (strcat "\nPaquete completo: " path "\nMallas: " (itoa (sslength meshes)) "; proyectos generales: " (itoa (length (cdr general))) "; lineas semanales: " (itoa (length (cdr weekly))) ".\nConvierte este unico JSON a MCD con MineCAD Encoder.")))
                (progn
                  (if (and backup (findfile backup)) (vl-file-rename backup path))
                  (princ "\nNo se pudo guardar el paquete. Se conserva el archivo anterior.")))))))))
  (if (and tmp (findfile tmp)) (vl-file-delete tmp))
  saved)

(defun c:MCDJSON (/ path answer)
  (cond
    ((= (getvar "LISPSYS") 0) (princ "\nRequiere LISPSYS=1 o 2 para JSON UTF-8; reinicia AutoCAD despues de cambiarlo."))
    ((setq path (getfiled "Guardar paquete de mina (mallas y disenos)" (strcat (getvar "DWGPREFIX") "mina.json") "json" 1))
      (setq answer "Si")
      (if (findfile path) (progn (initget "Si No") (setq answer (getkword "\nReemplazar paquete anterior [Si/No] <No>: "))))
      (if (equal answer "Si") (mcd:save-package path) (princ "\nCancelado."))))
  (princ))
(defun c:MCDJSONERRORES () (c:EXPORTERRORES))
