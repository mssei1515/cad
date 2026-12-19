(() => {
  "use strict";

  // Applies a draft with recovery using the caller's scope-specific checkpoint.
  function create({ namespace, currentScope, capture, restore, stabilize, propagate,
    acceptError, applicationText, reportConstraintFailure, snapshotValues, restoreValues }) {
    function apply(session, committed) {
      if (!session) return { success: false };
      const checkpoint = capture();
      const local = session.namespace === currentScope() && reportConstraintFailure ? snapshotValues() : null;
      try {
        for (const dimension of session.dimensions) {
          const item = dimension.constraint;
          const owner = session.namespace.sketches?.find(sketch => sketch.id === item.sketchId);
          if (!owner || !owner.locked && owner.id === session.namespace.activeSketchId) continue;
          const expected = owner.locked ? item.expression : dimension.renamedExpression ?? item.expression;
          if (dimension.name.trim() !== item.parameterName || !dimension.readOnly && namespace.expressionFromUserInput(dimension.expression) !== expected) {
            if (!owner.locked) throw new Error(applicationText("寸法・注記を変更するには所属スケッチの「編集」を選んでください", "Choose Edit for the owning sketch to change dimensions or annotations"));
            throw new Error(applicationText("ロック中のスケッチの寸法・注記は変更できません", "Unlock the owning sketch to edit dimensions or annotations"));
          }
        }
        const parameters = session.parameters.map(parameter => ({
          name: parameter.name.trim(), expression: namespace.expressionFromUserInput(parameter.expression),
        }));
        const dimensions = session.dimensions.map(dimension => ({
          constraint: dimension.constraint, name: dimension.name.trim(),
          expression: dimension.readOnly ? undefined : namespace.expressionFromUserInput(dimension.expression),
        }));
        const changed = dimensions.filter(({ constraint, expression }) =>
          expression !== undefined && expression !== constraint.expression && !constraint.annotationOwner).map(d => d.constraint);
        function applyValues() {
          session.namespace.parameters = parameters.map(p => ({ ...p }));
          for (const { constraint, name, expression } of dimensions) {
            constraint.parameterName = name;
            if (expression !== undefined) constraint.expression = expression;
          }
          namespace.ensureParameterNamespace(session.namespace);
          return changed;
        }
        applyValues();
        const result = stabilize(session.namespace, changed[0]);
        if (!result.success || result.dependent?.success === false || result.result.errorNorm > acceptError) {
          const error = new Error(result.result.reason || applicationText("拘束が成立しません", "Constraints could not be satisfied"));
          if (changed.length && local && !result.parameterError && !result.parameterNonConvergent) {
            // Preserve identity for the dialog's deferred choice. No propagation
            // has occurred yet, so only the active namespace needs restoring.
            reportConstraintFailure({ attempts: changed, solved: result, editing: true, retain: applyValues, committed });
            restoreValues(local);
            return { success: false, error };
          }
          throw error;
        }
        if (session.namespace !== currentScope()) propagate(session.namespace);
        committed();
        return { success: true };
      } catch (error) {
        restore(checkpoint);
        return { success: false, error };
      }
    }
    return Object.freeze({ apply });
  }
  // Retain the existing document-versus-local recovery boundary for parameter editing.
  // Propagation is supplied later, after the Block editing integration is constructed.
  function createEditingSupport({ namespace, currentScope, acceptError, applicationText, reportConstraintFailure,
    readEditingScope, readBlockEditor, snapshotDocument, snapshotValues, restoreValues,
    loadDocument, readDocumentName, stabilizeNamespace, stabilizeStoredNamespace, activeSketchId, isRootSketch }) {
    function stabilizeDocument(repairTarget) {
      return stabilizeNamespace(activeSketchId(), { repairTarget, allSketches: readEditingScope().sketches.filter(sketch => !isRootSketch(sketch)).map(sketch => sketch.id) });
    }
    function capture() {
      return { document: readBlockEditor() ? null : snapshotDocument(), local: readBlockEditor() ? snapshotValues() : null };
    }
    function restore(checkpoint) {
      if (readBlockEditor() && checkpoint.local) restoreValues(checkpoint.local);
      else if (checkpoint.document) loadDocument(JSON.parse(checkpoint.document), { documentNameFallback: readDocumentName() });
    }
    function stabilize(target, repairTarget) {
      return target === readEditingScope() ? stabilizeDocument(repairTarget) : stabilizeStoredNamespace(target);
    }
    function createApplication({ propagate }) {
      return create({ namespace, currentScope, acceptError, applicationText, capture, restore, stabilize, propagate, reportConstraintFailure,
        snapshotValues, restoreValues });
    }
    return Object.freeze({ stabilizeDocument, createApplication });
  }

  function createForWorkspace({ documentWorkspace, editingScope, blocks, history, checkpoint, parameters,
    storedDefinitions, presentation, acceptError, loadDocument, clearSelection, reportConstraintFailure }) {
    const { document: documentModel, workspace, sketches, parameters: namespace } = documentWorkspace;
    const { applicationText } = presentation.settings;
    const support = createEditingSupport({ namespace, currentScope: workspace.current, acceptError, applicationText, reportConstraintFailure,
      readEditingScope: () => editingScope.current, readBlockEditor: () => blocks.session.current,
      snapshotDocument: history.captureDocument, snapshotValues: checkpoint.captureValues, restoreValues: checkpoint.restoreValues,
      loadDocument, readDocumentName: () => documentModel.documentName,
      stabilizeNamespace: parameters.stabilize, stabilizeStoredNamespace: storedDefinitions.stabilize,
      activeSketchId: sketches.activeSketchId, isRootSketch: sketches.isRootSketch });
    const propagation = blocks.createPropagation({ clearSelection, applicationText,
      stabilizeDefinition: storedDefinitions.stabilize, stabilizeDocument: support.stabilizeDocument });
    const { createApplication } = support;
    const application = createApplication({ propagate: propagation.propagate });
    return Object.freeze({ ...support, propagation, application });
  }

  // Guard symbol removal shared by Geometry, Sketch, Block and annotation edits.
  function createDeletionGuard({ currentNamespace, symbolDeletionDependents, readLanguage, setHint, log }) {
    function guard(constraints, namespace = currentNamespace()) {
      const { removedNames, dependents } = symbolDeletionDependents(constraints, namespace);
      if (dependents.length === 0) return true;
      const message = readLanguage() === "en"
        ? `Cannot delete ${removedNames.join(", ")}; referenced by ${dependents.join(", ")}`
        : `${removedNames.join("、")} は ${dependents.join("、")} から参照されているため削除できません`;
      setHint(message, "error");
      log(message);
      return false;
    }
    return Object.freeze({ guard });
  }
  window.ParameterApplication = Object.freeze({ create, createEditingSupport, createForWorkspace, createDeletionGuard });
})();
