package com.g12.visitor.common;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DeadlockLoserDataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 全局异常处理：把异常统一翻译成 {code,message,data}，HTTP 状态与 code 同步。
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BizException.class)
    public ResponseEntity<Result<Void>> handleBiz(BizException e) {
        log.warn("biz error: status={} code={} detail={}", e.getHttpStatus(), e.getBizCode(), e.getMessage());
        return ResponseEntity.status(e.getHttpStatus())
                .body(Result.fail(e.getHttpStatus(), e.getBizCode()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Result<Void>> handleValid(MethodArgumentNotValidException e) {
        String detail = e.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(f -> f.getField() + " " + f.getDefaultMessage())
                .orElse("参数不合法");
        log.warn("param invalid: {}", detail);
        return ResponseEntity.badRequest()
                .body(Result.fail(400, ErrorCode.INVALID_PARAM));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Result<Void>> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        log.warn("argument type mismatch: name={} value={}", e.getName(), e.getValue());
        return ResponseEntity.badRequest()
                .body(Result.fail(400, ErrorCode.INVALID_PARAM));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<Result<Void>> handleNoResource(NoResourceFoundException e) {
        log.warn("no handler/resource: {}", e.getMessage());
        return ResponseEntity.status(404)
                .body(Result.fail(404, ErrorCode.NOT_FOUND));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Result<Void>> handleIllegalArgument(IllegalArgumentException e) {
        log.warn("illegal argument: {}", e.getMessage());
        return ResponseEntity.badRequest()
                .body(Result.fail(400, ErrorCode.INVALID_PARAM));
    }

    @ExceptionHandler(DuplicateKeyException.class)
    public ResponseEntity<Result<Void>> handleDuplicateKey(DuplicateKeyException e) {
        log.warn("duplicate key: {}", e.getMostSpecificCause().getMessage());
        return ResponseEntity.status(409)
                .body(Result.fail(409, ErrorCode.DUPLICATE_CHECKIN));
    }

    /**
     * 并发竞争的另一条路径：两笔核验同时 INSERT visitor_record，
     * InnoDB 检测到死锁后回滚其中一笔（MySQLTransactionRollbackException），
     * Spring 翻译为 DeadlockLoserDataAccessException / CannotAcquireLockException。
     * 语义与唯一键冲突相同——"该预约已被另一笔请求核验"，同样映射 409。
     */
    @ExceptionHandler({DeadlockLoserDataAccessException.class, CannotAcquireLockException.class})
    public ResponseEntity<Result<Void>> handleLockConflict(Exception e) {
        log.warn("concurrent checkin lock conflict: {}", e.getMessage());
        return ResponseEntity.status(409)
                .body(Result.fail(409, ErrorCode.DUPLICATE_CHECKIN));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Result<Void>> handleOther(Exception e) {
        log.error("unexpected error", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Result.fail(500, ErrorCode.INTERNAL_ERROR));
    }
}
