(defun c:MCDJSONTEST (/ ar mcd$why mcd$nonplanar r ok)
  ;; Geometry-only smoke test inside AutoCAD, no drawing changes.
  (setq ar (vlax-make-safearray vlax-vbDouble '(0 . 14))
        mcd$nonplanar 0 mcd$why nil)
  (vlax-safearray-fill ar '(0.0 0.0 0.0  4.0 0.0 0.0  4.0 4.0 0.0
                            2.0 1.0 0.0  0.0 4.0 0.0))
  (setq r (mcd:tri '(0 1 2 3 4) ar)
        ok (and r (= (length r) 9)))
  (princ (if ok "\nPentagono concavo: OK" "\nPentagono concavo: FALLO"))
  (setq mcd$why nil r (mcd:tri '(4 3 2 1 0) ar))
  (princ (if (and r (= (length r) 9)) "\nSentido inverso: OK" "\nSentido inverso: FALLO"))
  (setq mcd$why nil r (mcd:tri '(0 2 1 4) ar))
  (princ (if (not r) "\nAutointerseccion: OK" "\nAutointerseccion: FALLO"))
  (princ))
