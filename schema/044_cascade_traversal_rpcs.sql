-- Phase 3 Batch 3.1C: Cascade traversal RPCs for assertion_dependencies

-- ═══════════════════════════════════════════════════════════════════
-- Get all direct children of an assertion (one level down)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION get_assertion_children(
  p_assertion_id UUID
)
RETURNS TABLE(
  child_assertion_id UUID,
  dependency_type TEXT,
  dep_id UUID
) AS $$
  SELECT ad.child_assertion_id, ad.dependency_type, ad.id
  FROM assertion_dependencies ad
  WHERE ad.parent_assertion_id = p_assertion_id;
$$ LANGUAGE sql STABLE;

-- ═══════════════════════════════════════════════════════════════════
-- Get all direct parents of an assertion (one level up)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION get_assertion_parents(
  p_assertion_id UUID
)
RETURNS TABLE(
  parent_assertion_id UUID,
  dependency_type TEXT,
  dep_id UUID
) AS $$
  SELECT ad.parent_assertion_id, ad.dependency_type, ad.id
  FROM assertion_dependencies ad
  WHERE ad.child_assertion_id = p_assertion_id;
$$ LANGUAGE sql STABLE;

-- ═══════════════════════════════════════════════════════════════════
-- Recursive cascade traversal: walk downstream from a retracted
-- assertion, applying rules per dependency_type.
-- Returns all affected assertions with their cascade action.
--
-- Rules (from governance spec):
--   derived_from, inferred_from, extracted_from → retract
--   consolidated_from → retract if ALL sources retracted, else partial
--   corroborated_by → confidence_decay (0.8x)
--   contradicted_by → strengthen (1.2x, capped at 1.0)
--   semantic_derivation → confidence_decay (0.5x)
-- ═══════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION cascade_retraction(
  p_source_assertion_id UUID,
  p_max_depth INT DEFAULT 10
)
RETURNS TABLE(
  assertion_id UUID,
  cascade_action TEXT,  -- 'retract', 'confidence_decay', 'strengthen', 'partial_retract', 'depth_exceeded'
  confidence_multiplier FLOAT,
  depth INT,
  dependency_type TEXT,
  parent_id UUID
) AS $$
DECLARE
  current_depth INT := 0;
  queue UUID[] := ARRAY[p_source_assertion_id];
  visited UUID[] := ARRAY[]::UUID[];
  next_queue UUID[];
  rec RECORD;
BEGIN
  WHILE array_length(queue, 1) > 0 AND current_depth < p_max_depth LOOP
    current_depth := current_depth + 1;
    next_queue := ARRAY[]::UUID[];

    FOR rec IN
      SELECT ad.child_assertion_id, ad.dependency_type, ad.parent_assertion_id
      FROM assertion_dependencies ad
      WHERE ad.parent_assertion_id = ANY(queue)
    LOOP
      -- Skip if already visited (cycle detection)
      IF rec.child_assertion_id = ANY(visited) THEN
        CONTINUE;
      END IF;

      visited := array_append(visited, rec.child_assertion_id);

      -- Determine cascade action based on dependency_type
      CASE rec.dependency_type
        WHEN 'derived_from', 'inferred_from', 'extracted_from' THEN
          assertion_id := rec.child_assertion_id;
          cascade_action := 'retract';
          confidence_multiplier := 0.0;
          depth := current_depth;
          dependency_type := rec.dependency_type;
          parent_id := rec.parent_assertion_id;
          RETURN NEXT;
          -- Continue cascade from this retracted child
          next_queue := array_append(next_queue, rec.child_assertion_id);

        WHEN 'consolidated_from' THEN
          -- Check if ALL sources are retracted
          DECLARE
            total_sources INT;
            retracted_sources INT;
          BEGIN
            SELECT COUNT(*), COUNT(*) FILTER (
              WHERE a.status IN ('retracted', 'falsified')
            )
            INTO total_sources, retracted_sources
            FROM assertion_dependencies ad2
            JOIN assertions a ON a.id = ad2.parent_assertion_id
            WHERE ad2.child_assertion_id = rec.child_assertion_id
              AND ad2.dependency_type = 'consolidated_from';

            -- +1 because the current source is being retracted now
            IF retracted_sources + 1 >= total_sources THEN
              assertion_id := rec.child_assertion_id;
              cascade_action := 'retract';
              confidence_multiplier := 0.0;
              depth := current_depth;
              dependency_type := rec.dependency_type;
              parent_id := rec.parent_assertion_id;
              RETURN NEXT;
              next_queue := array_append(next_queue, rec.child_assertion_id);
            ELSE
              assertion_id := rec.child_assertion_id;
              cascade_action := 'partial_retract';
              confidence_multiplier := 0.7;
              depth := current_depth;
              dependency_type := rec.dependency_type;
              parent_id := rec.parent_assertion_id;
              RETURN NEXT;
            END IF;
          END;

        WHEN 'corroborated_by' THEN
          assertion_id := rec.child_assertion_id;
          cascade_action := 'confidence_decay';
          confidence_multiplier := 0.8;
          depth := current_depth;
          dependency_type := rec.dependency_type;
          parent_id := rec.parent_assertion_id;
          RETURN NEXT;
          -- Do NOT cascade further from corroboration decay

        WHEN 'contradicted_by' THEN
          assertion_id := rec.child_assertion_id;
          cascade_action := 'strengthen';
          confidence_multiplier := 1.2;
          depth := current_depth;
          dependency_type := rec.dependency_type;
          parent_id := rec.parent_assertion_id;
          RETURN NEXT;
          -- Do NOT cascade further from strengthening

        WHEN 'semantic_derivation' THEN
          assertion_id := rec.child_assertion_id;
          cascade_action := 'confidence_decay';
          confidence_multiplier := 0.5;
          depth := current_depth;
          dependency_type := rec.dependency_type;
          parent_id := rec.parent_assertion_id;
          RETURN NEXT;
          -- Do NOT cascade further from semantic decay

        ELSE
          -- Unknown dependency type: treat as confidence decay
          assertion_id := rec.child_assertion_id;
          cascade_action := 'confidence_decay';
          confidence_multiplier := 0.8;
          depth := current_depth;
          dependency_type := rec.dependency_type;
          parent_id := rec.parent_assertion_id;
          RETURN NEXT;
      END CASE;
    END LOOP;

    queue := next_queue;
  END LOOP;

  -- If we hit max depth and there are still items in queue, report them
  IF array_length(queue, 1) > 0 THEN
    FOR rec IN
      SELECT unnest(queue) AS remaining_id
    LOOP
      assertion_id := rec.remaining_id;
      cascade_action := 'depth_exceeded';
      confidence_multiplier := NULL;
      depth := p_max_depth;
      dependency_type := NULL;
      parent_id := NULL;
      RETURN NEXT;
    END LOOP;
  END IF;
END;
$$ LANGUAGE plpgsql STABLE;
